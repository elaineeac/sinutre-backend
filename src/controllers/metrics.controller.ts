import { Request, Response } from 'express';
import { prisma } from '../prisma';
import { loadProfile } from './profile.controller';

// Faixas de IMC (classificação da OMS).
export function bmiCategory(bmi: number): { key: string; label: string } {
  if (bmi < 18.5) return { key: 'under', label: 'Abaixo do peso' };
  if (bmi < 25) return { key: 'normal', label: 'Peso normal' };
  if (bmi < 30) return { key: 'over', label: 'Sobrepeso' };
  if (bmi < 35) return { key: 'obese1', label: 'Obesidade grau I' };
  if (bmi < 40) return { key: 'obese2', label: 'Obesidade grau II' };
  return { key: 'obese3', label: 'Obesidade grau III' };
}

function dayKey(date: Date, tzOffsetMin: number): string {
  // tzOffsetMin segue Date.getTimezoneOffset(): UTC-3 => 180
  return new Date(date.getTime() - tzOffsetMin * 60_000)
    .toISOString()
    .slice(0, 10);
}

// GET /metrics?tzOffset=180
// Devolve IMC (com faixa) e média calórica dos últimos 7 dias.
export async function getMetrics(req: Request, res: Response) {
  const userId = req.userId!;
  const parsedOffset = Number(req.query.tzOffset ?? 0);
  const tzOffset = Number.isFinite(parsedOffset) ? parsedOffset : 0;

  const profile = await loadProfile(userId);

  // IMC = peso / altura(m)²
  let bmi: { value: number; category: string; label: string } | null = null;
  if (profile.height && profile.weight) {
    const meters = profile.height / 100;
    const value = profile.weight / (meters * meters);
    const category = bmiCategory(value);
    bmi = {
      value: Math.round(value * 10) / 10,
      category: category.key,
      label: category.label,
    };
  }

  // Últimos 7 dias, contando o dia de hoje (no fuso do usuário).
  const now = new Date();
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    days.push(dayKey(new Date(now.getTime() - i * 86_400_000), tzOffset));
  }

  // Busca com folga de 1 dia nas pontas e filtra pela chave local.
  const since = new Date(now.getTime() - 8 * 86_400_000);
  const meals = await prisma.meal.findMany({
    where: { userId, eatTime: { gte: since } },
    include: { foods: true },
  });

  const perDay: Record<string, number> = Object.fromEntries(
    days.map((d) => [d, 0]),
  );

  for (const meal of meals) {
    const key = dayKey(meal.eatTime, tzOffset);
    if (key in perDay) {
      perDay[key] += meal.foods.reduce((sum, f) => sum + f.calories, 0);
    }
  }

  const daily = days.map((date) => ({
    date,
    calories: Math.round(perDay[date]),
  }));

  const total = daily.reduce((sum, d) => sum + d.calories, 0);
  const average = Math.round(total / 7);
  const goal = profile.targetCalories;

  return res.json({
    bmi,
    calories: {
      average,
      goal,
      // % da meta atingida pela média (null se não há meta)
      percentOfGoal: goal ? Math.round((average / goal) * 100) : null,
      daily,
    },
  });
}

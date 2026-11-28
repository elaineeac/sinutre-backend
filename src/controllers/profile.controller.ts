import { Request, Response } from 'express';
import { prisma } from '../prisma';
import { collect, requiredNumber } from '../utils/validation';

// Dados complementares do usuário (meta calórica, altura e peso).
// Reaproveitam as tabelas já existentes:
//  - HealthData (registro ativo)  -> meta calórica diária
//  - WeightLog (registro mais recente) -> altura (cm) e peso (kg)

export async function loadProfile(userId: number) {
  const [health, weight] = await Promise.all([
    prisma.healthData.findFirst({
      where: { userId, isActive: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.weightLog.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return {
    targetCalories: health?.targetDietDaily ?? null,
    height: weight?.height ?? null,
    weight: weight?.weight ?? null,
    levelActivity: health?.levelActivity ?? null,
    completed: Boolean(health && weight),
  };
}

// GET /profile
export async function getProfile(req: Request, res: Response) {
  return res.json(await loadProfile(req.userId!));
}

// PUT /profile — cadastra ou altera os dados complementares.
export async function saveProfile(req: Request, res: Response) {
  const userId = req.userId!;
  const body = req.body ?? {};

  const errors = collect(
    requiredNumber(body, 'targetCalories', 'Meta calórica', {
      min: 500,
      max: 10000,
      integer: true,
    }),
    requiredNumber(body, 'height', 'Altura (cm)', { min: 50, max: 260 }),
    requiredNumber(body, 'weight', 'Peso (kg)', { min: 10, max: 500 }),
  );

  if (errors.length > 0) {
    return res.status(400).json({ error: errors[0], errors });
  }

  const targetCalories = Number(body.targetCalories);
  const height = Number(body.height);
  const weight = Number(body.weight);

  await prisma.$transaction(async (tx) => {
    const active = await tx.healthData.findFirst({
      where: { userId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (active) {
      await tx.healthData.update({
        where: { id: active.id },
        data: { targetDietDaily: targetCalories },
      });
    } else {
      await tx.healthData.create({
        data: {
          userId,
          targetDietDaily: targetCalories,
          levelActivity: 'SEDENTARIO',
        },
      });
    }

    // Mantém o histórico de peso: cada alteração gera um novo registro.
    await tx.weightLog.create({
      data: { userId, height, weight },
    });
  });

  return res.json(await loadProfile(userId));
}

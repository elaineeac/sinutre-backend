import { Request, Response } from 'express';
import { prisma } from '../prisma';

export async function meals(
  req: Request,
  res: Response,
) {
  const meals = await prisma.meal.findMany({
    where: {
      userId: req.userId,
    },

    include: {
      foods: {
        include: {
          food: true,
        },
      },
    },

    orderBy: {
      createdAt: 'desc',
    },
  });

  const result = meals.map((meal) => {
    const totals = meal.foods.reduce(
      (acc, item) => {
        const factor = item.foodG / 100;

        acc.grams += item.foodG;

        acc.calories +=
          item.food.caloriesPer100g *
          factor;

        acc.carbs +=
          item.food.carbsPer100g *
          factor;

        acc.proteins +=
          item.food.proteinPer100g *
          factor;

        acc.fats +=
          item.food.fatPer100g *
          factor;

        return acc;
      },
      {
        grams: 0,
        calories: 0,
        carbs: 0,
        proteins: 0,
        fats: 0,
      },
    );

    return {
      id: meal.id,
      name: meal.description,
      type: meal.type,
      createdAt: meal.createdAt,
      eatTime: meal.eatTime,

      totals,

      items: meal.foods,
    };
  });

  return res.json(result);
}

export async function createMeal(
  req: Request,
  res: Response,
) {
  const userId = req.userId!;

  const { type, description } = req.body;

  // Aceita foodId/grams como número ou texto numérico; sem data, usa agora.
  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  const items: { foodId: number; grams: number }[] = rawItems.map(
    (i: { foodId: unknown; grams: unknown }) => ({
      foodId: Number(i?.foodId),
      grams: Number(i?.grams),
    }),
  );
  const eatTime = req.body.eatTime ?? new Date().toISOString();

  if (
    items.length === 0 ||
    !['snack', 'lunch', 'breakfast', 'dinner', 'other'].includes(type) ||
    Number.isNaN(new Date(eatTime).getTime()) ||
    items.some((i) => !Number.isInteger(i.foodId) || !(i.grams > 0))
  ) {
    return res.status(400).json({
      error: 'Dados da refeição inválidos. Confira os alimentos, as gramas e a data.',
    });
  }

  let meal;
  try {
  meal = await prisma.$transaction(
    async (tx) => {
      // Busca os alimentos envolvidos
      const foods = await tx.food.findMany({
        where: {
          id: {
            in: items.map(
              (i: { foodId: number }) =>
                i.foodId,
            ),
          },

          userId,
        },
      });

      if (foods.length !== items.length) {
        throw new Error(
          'Alimento não encontrado',
        );
      }

      // Cria a refeição
      const meal = await tx.meal.create({
        data: {
          type,
          eatTime: new Date(eatTime),
          description,
          userId,
        },
      });

      // Cria MealFood
      await tx.mealFood.createMany({
        data: items.map(
          (
            item: {
              foodId: number;
              grams: number;
            },
          ) => {
            const food = foods.find(
              (f) => f.id === item.foodId,
            )!;

            return {
              mealId: meal.id,

              foodId: food.id,

              foodG: item.grams,

              calories:
                (food.caloriesPer100g *
                  item.grams) /
                100,

              carbs:
                (food.carbsPer100g *
                  item.grams) /
                100,

              protein:
                (food.proteinPer100g *
                  item.grams) /
                100,

              fat:
                (food.fatPer100g *
                  item.grams) /
                100,
            };
          },
        ),
      });

      return meal;
    },
  );

  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao salvar refeição.';
    return res.status(400).json({ error: message });
  }

  return res.status(201).json(meal);
}


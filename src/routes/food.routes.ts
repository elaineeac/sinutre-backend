import { Router, Request, Response } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { prisma } from '../prisma';
import {
  collect,
  requiredNumber,
  requiredString,
} from '../utils/validation';

export const foodRouter = Router();

// Valida o corpo de cadastro/alteração de alimento.
function validateFood(body: Record<string, unknown>): string[] {
  return collect(
    requiredString(body, 'name', 'Nome'),
    requiredNumber(body, 'caloriesPer100g', 'Calorias', {
      min: 0,
      max: 1000,
    }),
    requiredNumber(body, 'carbsPer100g', 'Carboidratos', {
      min: 0,
      max: 100,
    }),
    requiredNumber(body, 'proteinPer100g', 'Proteínas', {
      min: 0,
      max: 100,
    }),
    requiredNumber(body, 'fatPer100g', 'Gorduras', {
      min: 0,
      max: 100,
    }),
  );
}

function foodData(body: Record<string, unknown>) {
  return {
    name: String(body.name).trim(),
    caloriesPer100g: Number(body.caloriesPer100g),
    carbsPer100g: Number(body.carbsPer100g),
    proteinPer100g: Number(body.proteinPer100g),
    fatPer100g: Number(body.fatPer100g),
  };
}

function parseId(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Id de alimento inválido.' });
    return null;
  }
  return id;
}

//foods/
foodRouter.get('/', requireAuth, async (req, res) => {
  const search = String(req.query.search ?? '');
  const foods = await prisma.food.findMany({
    where: {
      userId: req.userId!,
      name: {
        contains: search,
        mode: 'insensitive',
      },
    },
    take: 10,
    orderBy: {
      name: 'asc',
    },
  });

  return res.json(foods);
});

// GET /foods/all — lista completa para a página de alimentos.
foodRouter.get('/all', requireAuth, async (req, res) => {
  const foods = await prisma.food.findMany({
    where: { userId: req.userId! },
    orderBy: { name: 'asc' },
  });

  return res.json(foods);
});

foodRouter.post('/', requireAuth, async (req, res) => {
  if (req.userId === undefined) {
    return res.sendStatus(401);
  }

  const errors = validateFood(req.body ?? {});
  if (errors.length > 0) {
    return res.status(400).json({ error: errors[0], errors });
  }

  const food = await prisma.food.create({
    data: { ...foodData(req.body), userId: req.userId },
  });

  return res.status(201).json(food);
});

// PUT /foods/:id — altera um alimento do usuário logado.
foodRouter.put('/:id', requireAuth, async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;

  const errors = validateFood(req.body ?? {});
  if (errors.length > 0) {
    return res.status(400).json({ error: errors[0], errors });
  }

  const existing = await prisma.food.findFirst({
    where: { id, userId: req.userId! },
  });

  if (!existing) {
    return res.status(404).json({ error: 'Alimento não encontrado.' });
  }

  const food = await prisma.food.update({
    where: { id },
    data: foodData(req.body),
  });

  return res.json(food);
});

// DELETE /foods/:id — exclui um alimento do usuário logado.
// Alimentos já usados em refeições não podem ser excluídos,
// para não corromper o histórico.
foodRouter.delete('/:id', requireAuth, async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;

  const existing = await prisma.food.findFirst({
    where: { id, userId: req.userId! },
  });

  if (!existing) {
    return res.status(404).json({ error: 'Alimento não encontrado.' });
  }

  const usedCount = await prisma.mealFood.count({ where: { foodId: id } });

  if (usedCount > 0) {
    return res.status(409).json({
      error:
        'Este alimento já foi usado em refeições e não pode ser excluído.',
    });
  }

  await prisma.food.delete({ where: { id } });

  return res.sendStatus(204);
});

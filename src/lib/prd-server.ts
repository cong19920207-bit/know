import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  blocksToMarkdown,
  createDefaultBlock,
  ensureAtLeastOneBlock,
  markdownToInitialBlocks,
  normalizeBlocksForSave,
  type PrdBlockDto,
} from "@/lib/prd-blocks";

function jsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export function toPrdBlockDto(block: {
  id: string;
  prdId?: string;
  parentId: string | null;
  type: string;
  content: unknown;
  attrs: unknown;
  sortOrder: number;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}): PrdBlockDto {
  const normalized = normalizeBlocksForSave([block])[0];
  return {
    ...normalized,
    id: block.id,
    prdId: block.prdId,
    parentId: block.parentId,
    sortOrder: block.sortOrder,
    createdBy: block.createdBy,
    updatedBy: block.updatedBy,
    createdAt: block.createdAt,
    updatedAt: block.updatedAt,
  };
}

export function blockCreateData(prdId: string, block: PrdBlockDto, sortOrder: number) {
  return {
    prdId,
    parentId: block.parentId ?? null,
    type: block.type,
    content: jsonValue(block.content),
    attrs: block.attrs ? jsonValue(block.attrs) : undefined,
    sortOrder,
    createdBy: block.createdBy ?? "local-user",
    updatedBy: block.updatedBy ?? "local-user",
  };
}

export async function readPrd(id: string) {
  return db.prdDocument.findUnique({
    where: { id },
    include: {
      blocks: { orderBy: { sortOrder: "asc" } },
      versions: { orderBy: { version: "desc" } },
      requirementLinks: { include: { requirement: true } },
      comments: { orderBy: { createdAt: "desc" } },
    },
  });
}

export async function ensurePrdBlocks(id: string) {
  const prd = await readPrd(id);
  if (!prd) return null;
  if (prd.blocks.length) return prd;
  const latest = prd.versions[0];
  const blocks = latest?.content ? markdownToInitialBlocks(latest.content) : [createDefaultBlock("paragraph", 0)];
  await replacePrdBlocks(id, blocks);
  return readPrd(id);
}

export async function replacePrdBlocks(id: string, inputBlocks: unknown) {
  const blocks = ensureAtLeastOneBlock(normalizeBlocksForSave(inputBlocks));
  await db.$transaction(async (tx) => {
    await tx.prdBlock.deleteMany({ where: { prdId: id } });
    await tx.prdBlock.createMany({
      data: blocks.map((block, index) => blockCreateData(id, block, index)),
    });
    await tx.prdDocument.update({ where: { id }, data: { updatedAt: new Date() } });
  });
  return db.prdBlock.findMany({ where: { prdId: id }, orderBy: { sortOrder: "asc" } });
}

export async function publishPrd(id: string, summary?: string) {
  const prd = await ensurePrdBlocks(id);
  if (!prd) return null;
  const blocks = prd.blocks.map(toPrdBlockDto);
  const markdown = blocksToMarkdown(blocks);
  const nextVersion = prd.currentVersion + 1;
  await db.$transaction(async (tx) => {
    await tx.prdDocument.update({
      where: { id },
      data: { currentVersion: nextVersion, updatedAt: new Date() },
    });
    await tx.prdVersion.create({
      data: {
        prdId: id,
        version: nextVersion,
        content: markdown,
        blocksSnapshot: jsonValue(blocks),
        summary: summary?.trim() || null,
        createdBy: "local-user",
      },
    });
  });
  return readPrd(id);
}

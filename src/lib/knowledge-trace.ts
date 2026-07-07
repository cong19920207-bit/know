type LooseRecord = Record<string, unknown>;

export type VersionTraceMetadataInput = {
  source: "knowledge_change_set" | "manual_edit";
  changeSetId?: string | null;
  changeItemId?: string | null;
  documentVersionId?: string | null;
  changeType: string;
  reason: string;
  appliedBy?: string | null;
  appliedAt?: string | null;
};

function isRecord(value: unknown): value is LooseRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function stringValue(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" && value.trim() ? value : null;
}

function numberValue(value: unknown) {
  return typeof value === "number" ? value : null;
}

function arrayValue(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function metadataOf(version: LooseRecord) {
  return isRecord(version.metadata) ? version.metadata : {};
}

function sourcesOf(version: LooseRecord) {
  return arrayValue(version.sources).filter(isRecord);
}

function changeItemOf(version: LooseRecord) {
  return isRecord(version.changeItem) ? version.changeItem : null;
}

function changeSetOf(version: LooseRecord) {
  const changeItem = changeItemOf(version);
  return changeItem && isRecord(changeItem.changeSet) ? changeItem.changeSet : null;
}

function documentTitle(documentVersion: LooseRecord | null) {
  const document = documentVersion && isRecord(documentVersion.document) ? documentVersion.document : null;
  return stringValue(document?.logicalName) ?? stringValue(documentVersion?.fileName) ?? stringValue(documentVersion?.title);
}

function chunkDocumentTitle(chunk: LooseRecord | null) {
  const document = chunk && isRecord(chunk.document) ? chunk.document : null;
  return stringValue(document?.logicalName) ?? stringValue(document?.fileName) ?? stringValue(document?.title);
}

function snapshotItems(changeSet: LooseRecord | null) {
  const snapshot = changeSet && isRecord(changeSet.baseSnapshot) ? changeSet.baseSnapshot : null;
  return arrayValue(snapshot?.items).filter(isRecord);
}

function snapshotItemFor(version: LooseRecord) {
  const itemId = stringValue(version.changeItemId) ?? stringValue(metadataOf(version).changeItemId);
  if (!itemId) return null;
  return snapshotItems(changeSetOf(version)).find((item) => stringValue(item.itemId) === itemId || stringValue(item.changeItemId) === itemId) ?? null;
}

function reviewActionsFor(version: LooseRecord) {
  const itemId = stringValue(version.changeItemId) ?? stringValue(metadataOf(version).changeItemId);
  const changeSet = changeSetOf(version);
  return arrayValue(changeSet?.reviewActions).filter((action) => {
    if (!isRecord(action)) return false;
    if (!itemId) return true;
    const payload = isRecord(action.payload) ? action.payload : {};
    const payloadItemId = stringValue(payload.itemId);
    const payloadItemIds = arrayValue(payload.itemIds).filter((value): value is string => typeof value === "string");
    return payloadItemId === itemId || payloadItemIds.includes(itemId);
  });
}

function sourceChunkFrom(source: LooseRecord) {
  const chunk = isRecord(source.chunk) ? source.chunk : null;
  const rawText = stringValue(source.quote) ?? stringValue(chunk?.content) ?? "";
  return {
    id: stringValue(chunk?.id) ?? stringValue(source.chunkId),
    chunkId: stringValue(source.chunkId) ?? stringValue(chunk?.id),
    chunkIndex: numberValue(chunk?.chunkIndex),
    documentTitle: chunkDocumentTitle(chunk),
    sectionPath: arrayValue(chunk?.sectionPath).filter((value): value is string => typeof value === "string"),
    quote: stringValue(source.quote),
    rawText,
  };
}

function sourceDocumentFrom(version: LooseRecord) {
  const changeSet = changeSetOf(version);
  const documentVersion = changeSet && isRecord(changeSet.documentVersion) ? changeSet.documentVersion : null;
  const id = stringValue(documentVersion?.id);
  const title = documentTitle(documentVersion);
  if (id || title) return { id, title };

  const firstSource = sourcesOf(version)[0];
  const chunk = firstSource && isRecord(firstSource.chunk) ? firstSource.chunk : null;
  const document = chunk && isRecord(chunk.document) ? chunk.document : null;
  const fallbackId = stringValue(document?.id);
  const fallbackTitle = chunkDocumentTitle(chunk);
  return fallbackId || fallbackTitle ? { id: fallbackId, title: fallbackTitle } : null;
}

function evidenceOf(version: LooseRecord) {
  const snapshotItem = snapshotItemFor(version);
  return snapshotItem && isRecord(snapshotItem.evidence) ? snapshotItem.evidence : null;
}

export function buildVersionTraceMetadata(input: VersionTraceMetadataInput) {
  return {
    source: input.source,
    changeSetId: input.changeSetId ?? null,
    changeItemId: input.changeItemId ?? null,
    documentVersionId: input.documentVersionId ?? null,
    changeType: input.changeType,
    reason: input.reason,
    appliedBy: input.appliedBy ?? null,
    appliedAt: input.appliedAt ?? null,
  };
}

export function buildKnowledgeTimeline(knowledge: LooseRecord) {
  return sourcesOf({ sources: knowledge.versions })
    .map((version) => {
      const metadata = metadataOf(version);
      const changeSet = changeSetOf(version);
      const changeItem = changeItemOf(version);
      const snapshotItem = snapshotItemFor(version);
      const sourceChunks = sourcesOf(version).map(sourceChunkFrom);
      const changeType = stringValue(metadata.changeType) ?? stringValue(changeItem?.changeType) ?? "HISTORICAL_DATA";
      const reason = stringValue(metadata.reason) ?? stringValue(snapshotItem?.reason) ?? "历史版本缺少变更元数据。";
      return {
        id: stringValue(version.id),
        version: numberValue(version.version),
        title: stringValue(version.title),
        status: stringValue(version.status),
        content: stringValue(version.content) ?? "",
        createdAt: stringValue(version.createdAt),
        createdBy: stringValue(version.createdBy),
        changeType,
        reason,
        changeSet: changeSet ? {
          id: stringValue(changeSet.id),
          title: stringValue(changeSet.title),
          documentVersionId: stringValue(changeSet.documentVersionId),
        } : null,
        changeItem: changeItem ? {
          id: stringValue(changeItem.id),
          title: stringValue(changeItem.title),
          changeType: stringValue(changeItem.changeType),
          contentBefore: stringValue(changeItem.contentBefore),
          contentAfter: stringValue(changeItem.contentAfter),
        } : null,
        sourceDocument: sourceDocumentFrom(version),
        sourceChunks,
        evidence: evidenceOf(version),
        reviewActions: reviewActionsFor(version),
      };
    });
}

export function buildTraceSummary(knowledge: LooseRecord) {
  const timeline = buildKnowledgeTimeline(knowledge);
  const latest = timeline[0] ?? null;
  return {
    currentVersion: numberValue(knowledge.currentVersion) ?? 1,
    latestVersionCreatedAt: latest?.createdAt ?? null,
    latestChangeType: latest?.changeType ?? "HISTORICAL_DATA",
    latestChangeSetId: latest?.changeSet?.id ?? null,
    latestChangeSetTitle: latest?.changeSet?.title ?? null,
    latestSourceDocumentTitle: latest?.sourceDocument?.title ?? null,
    sourceChunkCount: latest?.sourceChunks.length ?? 0,
  };
}

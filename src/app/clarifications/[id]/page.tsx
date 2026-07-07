import ClarificationClient from "./clarification-client";

export default async function ClarificationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClarificationClient sessionId={id} />;
}

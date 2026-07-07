import { PrdDocumentClient } from "@/app/prds/[id]/prd-document-client";

type PageProps = { params: Promise<{ id: string }> };

export default async function PrdPage({ params }: PageProps) {
  const { id } = await params;
  return <PrdDocumentClient id={id} />;
}

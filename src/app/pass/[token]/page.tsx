import { PublicPassViewer } from "@/components/pass/PublicPassViewer";

export default async function ClinicPassPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicPassViewer token={token} />;
}

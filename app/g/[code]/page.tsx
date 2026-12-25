import { Room } from "@/components/game/room";

export default async function GamePage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  return <Room key={code} code={code} />;
}

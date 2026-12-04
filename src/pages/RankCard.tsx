import { useSearchParams } from "react-router-dom";
import PageHead from "@/components/PageHead";

const ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/rankcard`;

// Preview page: shows the real PNG produced by the rankcard function
const RankCard = () => {
  const [params] = useSearchParams();
  const src = `${ENDPOINT}?${params.toString()}`;
  return (
    <>
      <PageHead title="Картка рівня — Lanicat" description="Генератор карток рівнів Lanicat." path="/rank/rankcard/" noindex />
      <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-4">
        <img src={src} width={1000} height={350} alt="Картка рівня Lanicat" className="max-w-full h-auto" />
        <a href={src} className="text-sm text-primary underline" target="_blank" rel="noreferrer">Відкрити PNG</a>
      </main>
    </>
  );
};

export default RankCard;

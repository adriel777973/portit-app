export default function ComingSoon({ title, note }: { title: string; note: string }) {
  return (
    <div className="mx-auto max-w-md pt-10 text-center">
      <h1 className="font-display text-2xl font-extrabold">{title}</h1>
      <p className="muted mt-2 text-sm">{note}</p>
    </div>
  );
}

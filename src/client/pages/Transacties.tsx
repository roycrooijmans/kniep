export default function Transacties() {
  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Transacties</h1>
        <button className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white">
          Transactie toevoegen
        </button>
      </div>
      <p className="text-slate-500">
        Hier importeer, voeg je handmatig toe, categoriseer en bekijk je transacties.
      </p>
    </div>
  );
}

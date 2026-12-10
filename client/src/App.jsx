import { Routes, Route } from 'react-router-dom';

function Placeholder() {
  return (
    <main className="mx-auto max-w-5xl p-8">
      <h1 className="text-3xl font-bold">ShopStack</h1>
      <p className="mt-2 text-slate-600">Frontend scaffold. Pages arrive in later phases.</p>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Placeholder />} />
    </Routes>
  );
}

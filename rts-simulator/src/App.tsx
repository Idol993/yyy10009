import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Simulator from './pages/Simulator';
import Console from './pages/Console';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Simulator />} />
        <Route path="/console" element={<Console />} />
      </Routes>
    </BrowserRouter>
  );
}

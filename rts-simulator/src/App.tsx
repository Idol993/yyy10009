import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Simulator from './pages/Simulator';
import Console from './pages/Console';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/simulator" element={<Simulator />} />
        <Route path="/console" element={<Console />} />
      </Routes>
    </BrowserRouter>
  );
}

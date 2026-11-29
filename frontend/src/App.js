import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Home from './pages/Home';
import PlantList from './pages/PlantList';
import PlantDetail from './pages/PlantDetail';
import AIUpload from './pages/AIUpload';

function App() {
  return (
    <Router>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/plants" element={<PlantList />} />
        <Route path="/plants/:id" element={<PlantDetail />} />
        <Route path="/ai-upload" element={<AIUpload />} />
        {/* Samiksha's routes will be added here in Week 2 */}
      </Routes>
    </Router>
  );
}
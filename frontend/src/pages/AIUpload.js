import React, { useState } from 'react';
import { identifyPlant } from '../services/api';

const AIUpload = () => {
  const [images, setImages] = useState([]);
  const [plantHint, setPlantHint] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    setImages(files);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!images.length) return;

    setLoading(true);
    setError("");
    const formData = new FormData();
    images.forEach((file) => formData.append('images', file));
    if (plantHint.trim()) formData.append('plant_hint', plantHint.trim());

    try {
      const data = await identifyPlant(formData);
      if (data.demo_mode || data.offline || data.provider === "Built-in fallback") {
        setError("Image recognition is unavailable. The server returned a demo result, not an image identification. Configure a recognition provider in backend/.env and restart the backend.");
        setResult(null);
        return;
      }
      const confidence = Number(data.confidence);
      const hasConfidence = data.confidence !== null
        && data.confidence !== undefined
        && data.confidence !== ""
        && Number.isFinite(confidence);
      const uncertain = data.identification_status === "uncertain"
        || (hasConfidence && confidence < 70);
      if (uncertain) {
        setResult({
          ...data,
          identification_status: "uncertain",
          confidence_message: "This result is only a guess. Try clear, close-up photos of the leaves and whole plant in daylight. Avoid low-resolution images.",
        });
      } else {
        setResult(data);
      }
    } catch (err) {
      setError(err.message || "Image recognition is unavailable. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-5 text-center">
      <div className="max-w-600 mx-auto elevate-card p-5 bg-white rounded-5">
        <i className="bi bi-cpu text-success display-4 mb-3"></i>
        <h2 className="fw-bold">AI Plant Scanner</h2>
        <p className="text-muted">Upload clear photos of the leaves and whole plant. Results depend on image quality and the configured recognition provider.</p>
        
        <form onSubmit={handleUpload} className="mt-4">
          <label className="form-label text-start w-100" htmlFor="plantHint">Plant name hint (optional)</label>
          <input
            id="plantHint"
            type="text"
            className="form-control mb-3"
            maxLength={80}
            placeholder="e.g. Tulsi, Neem, Lemongrass"
            value={plantHint}
            onChange={(event) => setPlantHint(event.target.value)}
          />
          <p className="text-muted small text-start">Used to show reference information and compare suggestions; it does not force the AI result.</p>
          <input 
            type="file" 
            className="form-control mb-3" 
            accept="image/*" 
            multiple 
            onChange={handleFileChange} 
            required 
          />
          {images.length > 0 && (
            <div className="mb-3 text-secondary small">
              {images.length} image{images.length > 1 ? 's' : ''} selected
            </div>
          )}
          <button className="btn btn-success w-100 py-3 rounded-pill fw-bold" disabled={loading}>
            {loading ? "Analyzing Images..." : "Identify Plant"}
          </button>
        </form>

        {error && <div className="alert alert-danger mt-4" role="alert">{error}</div>}

        {result && (
          <div className="mt-5 animate-slide-up">
            <div className={`alert ${result.identification_status === "uncertain" ? "alert-danger" : "alert-success"} rounded-4`}>
              {result.identification_status === "uncertain" ? (
                <h4 className="fw-bold mb-1">No reliable identification</h4>
              ) : (
                <h4 className="fw-bold mb-1">Possible match: {result.plant_name || result.species || 'Unknown plant'}</h4>
              )}
              {result.identification_status === "uncertain" ? (
                <>
                  <p className="mb-1">Top suggestion only: {result.plant_name || result.species || 'Unknown plant'}</p>
                  <p className="mb-1">Suggested scientific name: {result.scientific_name || 'Unknown'}</p>
                  <p className="mb-1">Suggested family: {result.family || 'Not available'}</p>
                </>
              ) : (
                <>
                  <p className="mb-1">Scientific name: {result.scientific_name || 'Unknown'}</p>
                  <p className="mb-1">Family: {result.family || 'Not available'}</p>
                  <p className="mb-1"><strong>Traditional uses & reported benefits:</strong> {result.medicinal_uses || 'Information unavailable.'}</p>
                  <p className="mb-1"><strong>Care:</strong> {result.care_instructions || 'Information unavailable.'}</p>
                </>
              )}
              <p className="mb-1">Confidence Score: {result.confidence ? `${result.confidence}%` : 'N/A'}</p>
              {result.confidence_message && <p className="mb-1">{result.confidence_message}</p>}
              <p className="mb-0">Provider: {result.provider || (result.demo_mode ? 'Built-in fallback' : 'Plant.id')}</p>
            </div>
            {result.hint_profile && (
              <div className="alert alert-info rounded-4 text-start">
                <h5 className="fw-bold">Reference for your hint: {result.hint_profile.plant_name}</h5>
                <p className="mb-1">Scientific name: {result.hint_profile.scientific_name}</p>
                {result.hint_match_confidence !== null && result.hint_match_confidence !== undefined
                  ? <p className="mb-1">AI suggestion score for this plant: {result.hint_match_confidence}% (not confirmed)</p>
                  : <p className="mb-1">This plant was not among the AI provider's top suggestions.</p>}
                <p className="mb-1"><strong>Traditional uses & reported benefits:</strong> {result.hint_profile.medicinal_uses}</p>
                <p className="mb-0"><strong>Care:</strong> {result.hint_profile.care_instructions}</p>
                <small>General reference only; not a diagnosis or treatment recommendation.</small>
              </div>
            )}
            {Array.isArray(result.raw_scores) && result.raw_scores.length > 0 && (
              <div className="text-start mt-3">
                <h5 className="fw-bold">{result.identification_status === "uncertain" ? "Possible matches (not confirmed)" : "Other AI matches"}</h5>
                {result.raw_scores.slice(0, 5).map((match) => (
                  <div className="border rounded-3 p-3 mb-2" key={`${match.scientific_name}-${match.confidence}`}>
                    <strong>{match.plant_name || match.scientific_name}</strong> — {match.confidence}%
                    {match.medicinal_uses && <p className="mb-1 mt-2"><strong>Traditional uses & reported benefits:</strong> {match.medicinal_uses}</p>}
                    {match.care_instructions && <p className="mb-0"><strong>Care:</strong> {match.care_instructions}</p>}
                  </div>
                ))}
                <small className="text-muted">Suggestions and traditional-use information are educational and not medical advice.</small>
              </div>
            )}
            <button className="btn btn-outline-success mt-2">View Full Plant Profile</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AIUpload;
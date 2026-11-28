import os
from flask import Flask, request, jsonify
from werkzeug.utils import secure_filename
import numpy as np
import cv2

try:
    from tensorflow.keras.models import load_model
except Exception:
    load_model = None

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

MODEL_PATH = os.path.join('model', 'plant_classifier.h5')

# Load your trained Keras model here.
# Replace with the actual model architecture and preprocessing code.
model = None
if os.path.exists(MODEL_PATH):
    model = load_model(MODEL_PATH)

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg'}


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def preprocess_image(image_path):
    image = cv2.imread(image_path)
    image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    image = cv2.resize(image, (224, 224))
    image = image.astype('float32') / 255.0
    return np.expand_dims(image, axis=0)


def demo_verify_image(image_path):
    labels = ['Tulsi', 'Ashwagandha', 'Neem', 'Amla', 'Brahmi']
    filename = os.path.basename(image_path).lower()

    for label in labels:
        if label.lower() in filename:
            raw_scores = [round(0.95 if label == l else 0.01, 2) for l in labels]
            return label, 95.0, raw_scores

    image = cv2.imread(image_path)
    if image is None:
        return 'Unknown', 0.0, []

    avg_color = image.mean(axis=(0, 1))
    blue, green, red = avg_color

    if green >= red and green >= blue:
        species = 'Tulsi' if red >= blue else 'Neem'
    elif red >= green and red >= blue:
        species = 'Amla' if green >= blue else 'Ashwagandha'
    else:
        species = 'Brahmi'

    raw_scores = []
    for label in labels:
        if label == species:
            raw_scores.append(0.72)
        else:
            raw_scores.append(round(0.28 / (len(labels) - 1), 2))

    return species, round(raw_scores[labels.index(species)] * 100, 2), raw_scores


@app.route('/verify', methods=['POST'])
def verify_species():
    if 'image' not in request.files:
        return jsonify({'error': 'No image file provided'}), 400

    file = request.files['image']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400

    if file and allowed_file(file.filename):
        filename = secure_filename(file.filename)
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
        file.save(filepath)

        if model is None:
            species, confidence, raw_scores = demo_verify_image(filepath)
            return jsonify({
                'species': species,
                'confidence': confidence,
                'message': 'No trained model found; using demo verification mode.',
                'model_available': False,
                'demo_mode': True,
                'raw_scores': raw_scores
            })

        processed = preprocess_image(filepath)
        predictions = model.predict(processed)
        confidence = float(np.max(predictions))
        species_index = int(np.argmax(predictions))

        # TODO: map species_index to your actual plant label names.
        labels = ['Tulsi', 'Ashwagandha', 'Neem', 'Amla', 'Brahmi']
        species = labels[species_index] if species_index < len(labels) else 'Unknown'

        return jsonify({
            'species': species,
            'confidence': round(confidence * 100, 2),
            'raw_scores': predictions.tolist()
        })

    return jsonify({'error': 'Invalid file type'}), 400


@app.route('/', methods=['GET'])
def index():
    return jsonify({'message': 'GreenMitra AI verification service is running'})


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=6001, debug=True)

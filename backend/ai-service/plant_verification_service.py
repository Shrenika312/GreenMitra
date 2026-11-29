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
            return jsonify({
                'error': 'No trained plant classification model is configured.',
                'model_available': False
            }), 503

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

from flask import Flask, render_template, jsonify, request
import requests
import os
import math

app = Flask(__name__)

# API Configuration
API_BASE = "https://www.microburbs.com.au/report_generator/api"
API_TOKEN = "test"
HEADERS = {"Authorization": f"Bearer {API_TOKEN}"}

# Demo suburb (sandbox restriction)
DEFAULT_SUBURB = "Belmont North"
DEFAULT_STATE = "NSW"


def sanitize_json(obj):
    """Recursively clean data to ensure valid JSON (convert NaN/Infinity to None)"""
    if isinstance(obj, dict):
        return {k: sanitize_json(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [sanitize_json(item) for item in obj]
    elif isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return None
        return obj
    else:
        return obj


def fetch_api(endpoint, params=None, api_key=None):
    """Fetch data from Microburbs API"""
    try:
        url = f"{API_BASE}/{endpoint}"
        # Use provided API key or default
        headers = {"Authorization": f"Bearer {api_key if api_key else API_TOKEN}"}
        response = requests.get(url, headers=headers, params=params)
        response.raise_for_status()
        data = response.json()
        return sanitize_json(data)
    except requests.exceptions.RequestException as e:
        return {"error": str(e)}


@app.route('/')
def index():
    """Serve the main dashboard"""
    return render_template('index.html')


@app.route('/api/demographics')
def get_demographics():
    """Get demographic data for a suburb"""
    suburb = request.args.get('suburb', DEFAULT_SUBURB)
    state = request.args.get('state', DEFAULT_STATE)
    api_key = request.args.get('api_key')

    params = {'suburb': suburb, 'state': state}
    data = fetch_api('suburb/demographics', params, api_key)

    return jsonify(data)


@app.route('/api/ethnicity')
def get_ethnicity():
    """Get ethnicity data for a suburb"""
    suburb = request.args.get('suburb', DEFAULT_SUBURB)
    state = request.args.get('state', DEFAULT_STATE)

    params = {'suburb': suburb, 'state': state}
    data = fetch_api('suburb/ethnicity', params)

    return jsonify(data)


@app.route('/api/summary')
def get_summary():
    """Get summary scores for a suburb"""
    suburb = request.args.get('suburb', DEFAULT_SUBURB)
    state = request.args.get('state', DEFAULT_STATE)

    params = {'suburb': suburb, 'state': state}
    data = fetch_api('suburb/summary', params)

    return jsonify(data)


@app.route('/api/info')
def get_info():
    """Get basic info for a suburb"""
    suburb = request.args.get('suburb', DEFAULT_SUBURB)
    state = request.args.get('state', DEFAULT_STATE)

    params = {'suburb': suburb, 'state': state}
    data = fetch_api('suburb/info', params)

    return jsonify(data)


@app.route('/api/market')
def get_market():
    """Get market price history for a suburb"""
    suburb = request.args.get('suburb', DEFAULT_SUBURB)
    state = request.args.get('state', DEFAULT_STATE)

    params = {'suburb': suburb, 'state': state}
    data = fetch_api('suburb/market', params)

    return jsonify(data)


@app.route('/api/properties')
def get_properties():
    """Get current property listings for a suburb"""
    suburb = request.args.get('suburb', DEFAULT_SUBURB)
    state = request.args.get('state', DEFAULT_STATE)

    params = {'suburb': suburb, 'state': state}
    data = fetch_api('suburb/properties', params)

    return jsonify(data)


@app.route('/api/all')
def get_all_data():
    """Get all demographic data in one call"""
    suburb = request.args.get('suburb', DEFAULT_SUBURB)
    state = request.args.get('state', DEFAULT_STATE)
    api_key = request.args.get('api_key')

    params = {'suburb': suburb, 'state': state}

    # Fetch all data sources
    demographics = fetch_api('suburb/demographics', params, api_key)
    ethnicity = fetch_api('suburb/ethnicity', params, api_key)
    summary = fetch_api('suburb/summary', params, api_key)
    info = fetch_api('suburb/info', params, api_key)
    market = fetch_api('suburb/market', params, api_key)
    properties = fetch_api('suburb/properties', params, api_key)

    return jsonify({
        'demographics': demographics,
        'ethnicity': ethnicity,
        'summary': summary,
        'info': info,
        'market': market,
        'properties': properties
    })


if __name__ == '__main__':
    app.run(debug=True, port=5000)

// Chart instances
let charts = {};

// Color palette
const colors = {
    primary: '#2563eb',
    secondary: '#10b981',
    tertiary: '#f59e0b',
    purple: '#8b5cf6',
    pink: '#ec4899',
    teal: '#14b8a6',
    red: '#ef4444',
    blue: '#3b82f6',
    green: '#22c55e',
    yellow: '#eab308'
};

const colorArray = Object.values(colors);

// Initialize dashboard
async function initDashboard(suburb = 'Belmont North', state = 'NSW', apiKey = 'test') {
    try {
        // Clear existing charts
        destroyCharts();

        // Show loading state
        document.getElementById('highlights').innerHTML = '<div class="loading">Loading data...</div>';

        // Build query string
        let queryString = `suburb=${encodeURIComponent(suburb)}&state=${encodeURIComponent(state)}`;
        if (apiKey && apiKey !== 'test') {
            queryString += `&api_key=${encodeURIComponent(apiKey)}`;
        }

        const response = await fetch(`/api/all?${queryString}`);
        const data = await response.json();

        if (data.error) {
            showError('Failed to load data: ' + data.error);
            return;
        }

        // Check if any endpoint returned errors
        if (data.demographics?.error || data.summary?.error) {
            showError('Some data may be unavailable for this suburb. Check suburb name and API key.');
        }

        // Update info section
        updateSuburbInfo(data.info);

        // Create visualizations (prioritize hero visualizations)
        createMarketChart(data.market);
        createPropertyMap(data.properties);
        createLivabilityChart(data.summary);
        createPopulationChart(data.demographics);
        createAgeChart(data.demographics);
        createIncomeChart(data.demographics);
        createHighlights(data);

    } catch (error) {
        showError('Error loading dashboard: ' + error.message);
    }
}

function destroyCharts() {
    // Destroy existing Chart.js instances
    Object.values(charts).forEach(chart => {
        if (chart && typeof chart.destroy === 'function') {
            chart.destroy();
        }
    });
    charts = {};

    // Clear comparison panels
    const comparisonPanels = document.querySelectorAll('.comparison-panel');
    comparisonPanels.forEach(panel => panel.classList.remove('active'));

    // Clear narrative panel
    const narrativePanel = document.getElementById('livabilityNarrative');
    if (narrativePanel) {
        narrativePanel.classList.remove('active');
        narrativePanel.innerHTML = '';
    }
}

function updateSuburbInfo(infoData) {
    if (!infoData || !infoData.information) return;

    const info = infoData.information;
    document.getElementById('suburbName').textContent = info.area_name;
    document.getElementById('stateName').textContent = info.state;
    document.getElementById('postcode').textContent = info.postcode;
    document.getElementById('region').textContent = info.geo_divisions.region;
}

function createMarketChart(marketData) {
    if (!marketData || !marketData.results) return;

    // Flatten nested arrays - API returns array of arrays [houses, units]
    const allResults = marketData.results.flat();

    // Sort by date
    const houseData = allResults.filter(r => r.property_type === 'house').sort((a, b) =>
        new Date(a.date) - new Date(b.date)
    );
    const unitData = allResults.filter(r => r.property_type === 'unit').sort((a, b) =>
        new Date(a.date) - new Date(b.date)
    );

    if (houseData.length === 0 && unitData.length === 0) return;

    const dates = houseData.length > 0 ? houseData.map(d => {
        const date = new Date(d.date);
        return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
    }) : unitData.map(d => {
        const date = new Date(d.date);
        return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
    });

    // Calculate appreciation
    if (houseData.length > 0) {
        const firstPrice = houseData[0].value;
        const lastPrice = houseData[houseData.length - 1].value;
        const appreciation = ((lastPrice - firstPrice) / firstPrice * 100).toFixed(1);
        const years = houseData.length / 12; // Approximate years

        document.getElementById('marketInsight').textContent =
            `House prices have grown ${appreciation}% over ${Math.round(years)} years, indicating ${appreciation > 50 ? 'strong' : 'steady'} neighborhood desirability and stability.`;
    }

    const datasets = [];

    if (houseData.length > 0) {
        datasets.push({
            label: 'House Median Price (Suburb)',
            data: houseData.map(d => d.value),
            borderColor: colors.primary,
            backgroundColor: colors.primary + '20',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            pointHoverRadius: 5,
            borderWidth: 2
        });

        datasets.push({
            label: 'House Median Price (Region)',
            data: houseData.map(d => d.cr.value),
            borderColor: colors.tertiary,
            borderDash: [5, 5],
            fill: false,
            tension: 0.4,
            pointRadius: 0,
            pointHoverRadius: 4,
            borderWidth: 2
        });
    }

    if (unitData.length > 0) {
        datasets.push({
            label: 'Unit Median Price (Suburb)',
            data: unitData.map(d => d.value),
            borderColor: colors.secondary,
            backgroundColor: colors.secondary + '20',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            pointHoverRadius: 5,
            borderWidth: 2
        });
    }

    const ctx = document.getElementById('marketChart');
    charts.market = new Chart(ctx, {
        type: 'line',
        data: {
            labels: dates,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': $' + context.parsed.y.toLocaleString();
                        }
                    }
                }
            },
            scales: {
                x: {
                    ticks: {
                        maxRotation: 45,
                        minRotation: 45,
                        autoSkip: true,
                        maxTicksLimit: 20
                    }
                },
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return '$' + (value / 1000).toFixed(0) + 'k';
                        }
                    }
                }
            },
            onClick: (event, elements) => {
                if (elements.length > 0) {
                    handleMarketChartClick(elements[0], houseData, dates);
                }
            }
        }
    });
}

// Track selected points for comparison
let selectedPoints = [];

function handleMarketChartClick(element, houseData, dates) {
    const dataIndex = element.index;
    const date = dates[dataIndex];
    const price = houseData[dataIndex].value;

    // Add to selected points
    selectedPoints.push({ date, price, dataIndex });

    // Keep only last 2 points
    if (selectedPoints.length > 2) {
        selectedPoints.shift();
    }

    // If we have 2 points, calculate comparison
    if (selectedPoints.length === 2) {
        const point1 = selectedPoints[0];
        const point2 = selectedPoints[1];

        // Ensure chronological order
        const [earlier, later] = point1.dataIndex < point2.dataIndex ?
            [point1, point2] : [point2, point1];

        // Calculate metrics
        const priceChange = later.price - earlier.price;
        const percentChange = ((priceChange / earlier.price) * 100).toFixed(1);

        // Calculate time period
        const date1 = new Date(earlier.date.split('-')[0], parseInt(earlier.date.split('-')[1]) - 1);
        const date2 = new Date(later.date.split('-')[0], parseInt(later.date.split('-')[1]) - 1);
        const monthsDiff = (date2.getFullYear() - date1.getFullYear()) * 12 +
                          (date2.getMonth() - date1.getMonth());
        const yearsDiff = (monthsDiff / 12).toFixed(1);

        // Calculate annual growth rate
        const annualGrowth = yearsDiff > 0 ?
            (Math.pow(later.price / earlier.price, 1 / yearsDiff) - 1) * 100 : 0;

        // Update UI
        document.getElementById('compareDate1').textContent = earlier.date;
        document.getElementById('compareDate2').textContent = later.date;
        document.getElementById('comparePriceChange').textContent =
            '$' + priceChange.toLocaleString();
        document.getElementById('comparePriceChange').className =
            'metric-value ' + (priceChange >= 0 ? 'positive' : 'negative');
        document.getElementById('comparePercentage').textContent =
            percentChange + '%';
        document.getElementById('comparePercentage').className =
            'metric-value ' + (percentChange >= 0 ? 'positive' : 'negative');
        document.getElementById('compareTimePeriod').textContent =
            yearsDiff + ' years (' + monthsDiff + ' months)';
        document.getElementById('compareAnnualGrowth').textContent =
            annualGrowth.toFixed(1) + '% per year';
        document.getElementById('compareAnnualGrowth').className =
            'metric-value ' + (annualGrowth >= 0 ? 'positive' : 'negative');

        // Show comparison panel
        document.getElementById('marketComparison').classList.add('active');
    }
}

function createPropertyMap(propertiesData) {
    if (!propertiesData || !propertiesData.results || propertiesData.results.length === 0) return;

    // Filter properties with valid coordinates (coordinates are nested)
    const validProperties = propertiesData.results.filter(p =>
        p.coordinates &&
        p.coordinates.latitude != null &&
        p.coordinates.longitude != null &&
        !isNaN(p.coordinates.latitude) &&
        !isNaN(p.coordinates.longitude) &&
        p.coordinates.latitude !== 0 &&
        p.coordinates.longitude !== 0
    );

    if (validProperties.length === 0) {
        // No valid coordinates - show message
        document.getElementById('mapInsight').textContent =
            `No properties with valid location data available for mapping.`;
        document.getElementById('propertyMap').innerHTML =
            '<div style="display: flex; align-items: center; justify-content: center; height: 400px; color: #64748b;">No mappable properties available</div>';
        return;
    }

    // Calculate center point from valid properties
    const avgLat = validProperties.reduce((sum, p) => sum + p.coordinates.latitude, 0) / validProperties.length;
    const avgLng = validProperties.reduce((sum, p) => sum + p.coordinates.longitude, 0) / validProperties.length;

    // Initialize map
    const map = L.map('propertyMap').setView([avgLat, avgLng], 14);

    // Add tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    }).addTo(map);

    // Add markers for each valid property
    validProperties.forEach(property => {
        const price = property.price ? '$' + property.price.toLocaleString() : 'Contact Agent';
        const type = property.property_type || 'Property';
        const attrs = property.attributes || {};
        const beds = attrs.bedrooms ? attrs.bedrooms + ' bed' : '';
        const baths = attrs.bathrooms ? attrs.bathrooms + ' bath' : '';
        const land = attrs.land_size ? attrs.land_size + 'm²' : '';

        // Determine marker color based on price (if numeric)
        let markerColor = '#2563eb'; // default blue
        if (property.price) {
            if (property.price > 800000) markerColor = '#ef4444'; // red
            else if (property.price > 600000) markerColor = '#f59e0b'; // orange
            else markerColor = '#10b981'; // green
        }

        const marker = L.circleMarker([property.coordinates.latitude, property.coordinates.longitude], {
            radius: 8,
            fillColor: markerColor,
            color: '#fff',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.8
        }).addTo(map);

        const popupContent = `
            <div class="property-popup">
                <h3>${type.charAt(0).toUpperCase() + type.slice(1)}</h3>
                <p class="price">${price}</p>
                ${beds || baths ? `<p>${beds} ${baths}</p>` : ''}
                ${land ? `<p>Land: ${land}</p>` : ''}
                ${property.area_name ? `<p><small>${property.area_name}</small></p>` : ''}
            </div>
        `;

        marker.bindPopup(popupContent);
    });

    // Add legend to map
    const legend = L.control({ position: 'bottomright' });
    legend.onAdd = function() {
        const div = L.DomUtil.create('div', 'map-legend');
        div.innerHTML = `
            <h4>Property Prices</h4>
            <div class="legend-item">
                <div class="legend-color" style="background-color: #10b981;"></div>
                <span class="legend-label">&lt; $600k</span>
            </div>
            <div class="legend-item">
                <div class="legend-color" style="background-color: #f59e0b;"></div>
                <span class="legend-label">$600k - $800k</span>
            </div>
            <div class="legend-item">
                <div class="legend-color" style="background-color: #ef4444;"></div>
                <span class="legend-label">&gt; $800k</span>
            </div>
            <div class="legend-item">
                <div class="legend-color" style="background-color: #2563eb;"></div>
                <span class="legend-label">Price N/A</span>
            </div>
        `;
        return div;
    };
    legend.addTo(map);

    // Update insight
    const totalProperties = propertiesData.results.length;
    const priceRange = validProperties
        .filter(p => p.price)
        .map(p => p.price)
        .sort((a, b) => a - b);

    if (priceRange.length > 0) {
        const minPrice = (priceRange[0] / 1000).toFixed(0);
        const maxPrice = (priceRange[priceRange.length - 1] / 1000).toFixed(0);
        document.getElementById('mapInsight').textContent =
            `${validProperties.length} of ${totalProperties} listings mapped, ranging from $${minPrice}k to $${maxPrice}k. Geographic distribution shows active market across the suburb.`;
    } else {
        document.getElementById('mapInsight').textContent =
            `${validProperties.length} of ${totalProperties} listings shown on map. Click markers for details.`;
    }
}

function createPopulationChart(demographics) {
    if (!demographics || !demographics.population) return;

    const population = demographics.population.sort((a, b) =>
        new Date(a.date) - new Date(b.date)
    );

    const years = population.map(p => new Date(p.date).getFullYear());
    const values = population.map(p => p.value);
    const crValues = population.map(p => p.cr.value);

    const change = ((values[values.length - 1] - values[0]) / values[0] * 100).toFixed(1);
    const trend = change > 0 ? 'increased' : 'decreased';

    document.getElementById('populationInsight').textContent =
        `Population has ${trend} by ${Math.abs(change)}% from ${years[0]} to ${years[years.length - 1]}`;

    const ctx = document.getElementById('populationChart');
    charts.population = new Chart(ctx, {
        type: 'line',
        data: {
            labels: years,
            datasets: [{
                label: 'Suburb Population',
                data: values,
                borderColor: colors.primary,
                backgroundColor: colors.primary + '20',
                fill: true,
                tension: 0.4,
                pointRadius: 5,
                pointHoverRadius: 7
            }, {
                label: 'Council Region Average',
                data: crValues,
                borderColor: colors.tertiary,
                backgroundColor: colors.tertiary + '20',
                borderDash: [5, 5],
                fill: false,
                tension: 0.4,
                pointRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    mode: 'index',
                    intersect: false
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return value.toLocaleString();
                        }
                    }
                }
            },
            onClick: (event, elements) => {
                if (elements.length > 0) {
                    handlePopulationChartClick(elements[0], population, years);
                }
            }
        }
    });
}

// Track selected points for population comparison
let selectedPopulationPoints = [];

function handlePopulationChartClick(element, populationData, years) {
    const dataIndex = element.index;
    const year = years[dataIndex];
    const value = populationData[dataIndex].value;

    // Add to selected points
    selectedPopulationPoints.push({ year, value, dataIndex });

    // Keep only last 2 points
    if (selectedPopulationPoints.length > 2) {
        selectedPopulationPoints.shift();
    }

    // If we have 2 points, calculate comparison
    if (selectedPopulationPoints.length === 2) {
        const point1 = selectedPopulationPoints[0];
        const point2 = selectedPopulationPoints[1];

        // Ensure chronological order
        const [earlier, later] = point1.dataIndex < point2.dataIndex ?
            [point1, point2] : [point2, point1];

        // Calculate metrics
        const popChange = later.value - earlier.value;
        const percentChange = ((popChange / earlier.value) * 100).toFixed(1);
        const yearsDiff = later.year - earlier.year;

        // Calculate annual growth rate (CAGR)
        const annualGrowth = yearsDiff > 0 ?
            (Math.pow(later.value / earlier.value, 1 / yearsDiff) - 1) * 100 : 0;

        // Update UI
        document.getElementById('popCompareDate1').textContent = earlier.year;
        document.getElementById('popCompareDate2').textContent = later.year;
        document.getElementById('popCompareChange').textContent =
            (popChange >= 0 ? '+' : '') + popChange.toLocaleString();
        document.getElementById('popCompareChange').className =
            'metric-value ' + (popChange >= 0 ? 'positive' : 'negative');
        document.getElementById('popComparePercentage').textContent =
            (percentChange >= 0 ? '+' : '') + percentChange + '%';
        document.getElementById('popComparePercentage').className =
            'metric-value ' + (percentChange >= 0 ? 'positive' : 'negative');
        document.getElementById('popCompareTimePeriod').textContent =
            yearsDiff + ' years';
        document.getElementById('popCompareAnnualGrowth').textContent =
            annualGrowth.toFixed(2) + '% per year';
        document.getElementById('popCompareAnnualGrowth').className =
            'metric-value ' + (annualGrowth >= 0 ? 'positive' : 'negative');

        // Show comparison panel
        document.getElementById('populationComparison').classList.add('active');
    }
}

function createAgeChart(demographics) {
    if (!demographics || !demographics.age_brackets) return;

    // Filter out totals and get persons data
    const ageData = demographics.age_brackets.filter(a =>
        a.gender === 'persons' && a.age !== 'Total'
    );

    const labels = ageData.map(a => a.age);
    const values = ageData.map(a => (a.proportion * 100).toFixed(1));

    const dominantAge = ageData.reduce((prev, current) =>
        prev.proportion > current.proportion ? prev : current
    );

    document.getElementById('ageInsight').textContent =
        `Largest age group: ${dominantAge.age} (${(dominantAge.proportion * 100).toFixed(1)}%)`;

    const ctx = document.getElementById('ageChart');
    charts.age = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Population %',
                data: values,
                backgroundColor: colorArray,
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return value + '%';
                        }
                    }
                }
            }
        }
    });
}

function createIncomeChart(demographics) {
    if (!demographics || !demographics.income) return;

    const labels = demographics.income.map(i => i.income_bracket);
    const values = demographics.income.map(i => (i.proportion * 100).toFixed(1));
    const medianIncome = demographics.income[0].median_income;

    document.getElementById('incomeInsight').textContent =
        `Median household income: $${medianIncome.toLocaleString()}`;

    const ctx = document.getElementById('incomeChart');
    charts.income = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: colorArray,
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.label + ': ' + context.parsed + '%';
                        }
                    }
                }
            }
        }
    });
}

function createEthnicityChart(ethnicityData) {
    if (!ethnicityData || !ethnicityData.results) return;

    // Aggregate ethnicity data across all SA1 areas
    const ethnicityMap = {};

    ethnicityData.results.forEach(sa1 => {
        Object.entries(sa1.ethnicity).forEach(([ethnicity, proportion]) => {
            ethnicityMap[ethnicity] = (ethnicityMap[ethnicity] || 0) + proportion;
        });
    });

    // Calculate averages
    const count = ethnicityData.results.length;
    Object.keys(ethnicityMap).forEach(key => {
        ethnicityMap[key] = (ethnicityMap[key] / count * 100).toFixed(1);
    });

    // Sort by proportion
    const sorted = Object.entries(ethnicityMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8); // Top 8 groups

    const labels = sorted.map(e => e[0]);
    const values = sorted.map(e => e[1]);

    const ctx = document.getElementById('ethnicityChart');
    charts.ethnicity = new Chart(ctx, {
        type: 'polarArea',
        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: colorArray,
                borderWidth: 1,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.label + ': ' + context.parsed.toFixed(1) + '%';
                        }
                    }
                }
            },
            scales: {
                r: {
                    ticks: {
                        display: false
                    }
                }
            }
        }
    });
}

// Store livability data globally for interactivity
let livabilityFullData = null;
let livabilityVisibleDimensions = new Set();

function createLivabilityChart(summaryData) {
    if (!summaryData || !summaryData.results) return;

    // Store full data
    livabilityFullData = summaryData.results;

    // Extract numeric scores
    const scores = summaryData.results.map(item => {
        let value = item.value;
        const match = value.match(/(\d+)\/(\d+)/);
        if (match) {
            const score = parseInt(match[1]);
            const max = parseInt(match[2]);
            return (score / max) * 100;
        }
        return 0;
    });

    const labels = summaryData.results.map(item =>
        item.name.replace(' Score', '')
    );

    // Initialize all dimensions as visible
    labels.forEach((_, index) => livabilityVisibleDimensions.add(index));

    // Create toggle controls
    createLivabilityToggles(labels);

    const ctx = document.getElementById('livabilityChart');
    charts.livability = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Score',
                data: scores,
                backgroundColor: colors.primary + '40',
                borderColor: colors.primary,
                borderWidth: 2,
                pointBackgroundColor: colors.primary,
                pointBorderColor: '#fff',
                pointHoverBackgroundColor: '#fff',
                pointHoverBorderColor: colors.primary,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.label + ': ' + context.parsed.r.toFixed(0) + '/100';
                        }
                    }
                }
            },
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: {
                        stepSize: 20
                    }
                }
            },
            onClick: (event, elements, chart) => {
                if (elements.length > 0) {
                    const visibleIndex = elements[0].index;
                    // Map back to original index if chart has been filtered
                    const originalIndex = chart.visibleIndexMap
                        ? chart.visibleIndexMap[visibleIndex]
                        : visibleIndex;
                    showLivabilityNarrative(originalIndex);
                }
            }
        }
    });
}

function createLivabilityToggles(labels) {
    const togglesContainer = document.getElementById('livabilityToggles');
    togglesContainer.innerHTML = '';

    labels.forEach((label, index) => {
        const toggleDiv = document.createElement('div');
        toggleDiv.className = 'toggle-item';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = `livability-toggle-${index}`;
        checkbox.checked = true;
        checkbox.addEventListener('change', () => toggleLivabilityDimension(index));

        const labelEl = document.createElement('label');
        labelEl.htmlFor = `livability-toggle-${index}`;
        labelEl.textContent = label;

        toggleDiv.appendChild(checkbox);
        toggleDiv.appendChild(labelEl);
        togglesContainer.appendChild(toggleDiv);
    });

    // Add select/deselect all handlers
    document.getElementById('selectAllLivability').addEventListener('click', () => {
        labels.forEach((_, index) => {
            document.getElementById(`livability-toggle-${index}`).checked = true;
            livabilityVisibleDimensions.add(index);
        });
        updateLivabilityChart();
    });

    document.getElementById('deselectAllLivability').addEventListener('click', () => {
        labels.forEach((_, index) => {
            document.getElementById(`livability-toggle-${index}`).checked = false;
            livabilityVisibleDimensions.delete(index);
        });
        updateLivabilityChart();
    });
}

function toggleLivabilityDimension(index) {
    if (livabilityVisibleDimensions.has(index)) {
        livabilityVisibleDimensions.delete(index);
    } else {
        livabilityVisibleDimensions.add(index);
    }
    updateLivabilityChart();
}

function updateLivabilityChart() {
    if (!charts.livability || !livabilityFullData) return;

    const allLabels = livabilityFullData.map(item => item.name.replace(' Score', ''));
    const allScores = livabilityFullData.map(item => {
        const match = item.value.match(/(\d+)\/(\d+)/);
        if (match) {
            return (parseInt(match[1]) / parseInt(match[2])) * 100;
        }
        return 0;
    });

    // Filter to only visible dimensions (both labels and data)
    const visibleLabels = [];
    const visibleData = [];
    const visibleIndexMap = []; // Track original indices

    allLabels.forEach((label, index) => {
        if (livabilityVisibleDimensions.has(index)) {
            visibleLabels.push(label);
            visibleData.push(allScores[index]);
            visibleIndexMap.push(index);
        }
    });

    // Update chart with filtered data
    charts.livability.data.labels = visibleLabels;
    charts.livability.data.datasets[0].data = visibleData;

    // Store the index map for click handling
    charts.livability.visibleIndexMap = visibleIndexMap;

    charts.livability.update();
}

function showLivabilityNarrative(index) {
    const item = livabilityFullData[index];
    const narrativePanel = document.getElementById('livabilityNarrative');

    const narrativeHtml = `
        <h3>${item.name}</h3>
        <div class="narrative-meta">
            <div class="narrative-meta-item">
                <span class="label">Score:</span>
                <span class="value">${item.value}</span>
            </div>
            <div class="narrative-meta-item">
                <span class="label">Rating:</span>
                <span class="value">${item.comment}</span>
            </div>
        </div>
        <div class="narrative-text">
            ${item.summary.join(' ')}
        </div>
        <div class="narrative-adjectives">
            <strong>Character:</strong> ${item.adjectives.join(', ')}
        </div>
    `;

    narrativePanel.innerHTML = narrativeHtml;
    narrativePanel.classList.add('active');
}

function createHighlights(data) {
    const highlights = document.getElementById('highlights');
    highlights.innerHTML = '';

    const items = [];

    // Population highlight
    if (data.demographics && data.demographics.population) {
        const latest = data.demographics.population.sort((a, b) =>
            new Date(b.date) - new Date(a.date)
        )[0];
        items.push({
            icon: '👥',
            label: 'Current Population',
            value: latest.value.toLocaleString()
        });
    }

    // Market price highlight
    if (data.market && data.market.results) {
        const allResults = data.market.results.flat();
        const houseData = allResults
            .filter(r => r.property_type === 'house')
            .sort((a, b) => new Date(b.date) - new Date(a.date));

        if (houseData.length > 0) {
            const latestPrice = houseData[0].value;
            items.push({
                icon: '🏠',
                label: 'Current House Median',
                value: '$' + (latestPrice / 1000).toFixed(0) + 'k'
            });
        }
    }

    // Income highlight
    if (data.demographics && data.demographics.income) {
        const medianIncome = data.demographics.income[0].median_income;
        items.push({
            icon: '💰',
            label: 'Median Income',
            value: '$' + medianIncome.toLocaleString()
        });
    }

    // Top livability score
    if (data.summary && data.summary.results) {
        const topScore = data.summary.results.reduce((prev, current) => {
            const prevVal = parseInt(prev.value.split('/')[0]);
            const currVal = parseInt(current.value.split('/')[0]);
            return currVal > prevVal ? current : prev;
        });
        items.push({
            icon: '⭐',
            label: 'Strongest Feature',
            value: topScore.name.replace(' Score', '')
        });
    }

    // Property listings count
    if (data.properties && data.properties.results) {
        items.push({
            icon: '📍',
            label: 'Active Listings',
            value: data.properties.results.length + ' properties'
        });
    }

    // Render highlights
    items.forEach(item => {
        const div = document.createElement('div');
        div.className = 'highlight-item';
        div.innerHTML = `
            <div class="highlight-icon">${item.icon}</div>
            <div class="highlight-text">
                <div class="highlight-label">${item.label}</div>
                <div class="highlight-value">${item.value}</div>
            </div>
        `;
        highlights.appendChild(div);
    });
}

function showError(message) {
    const errorEl = document.getElementById('error');
    errorEl.textContent = message;
    errorEl.style.display = 'block';
    setTimeout(() => {
        errorEl.style.display = 'none';
    }, 5000);
}

// Settings panel handlers
function initSettingsPanel() {
    const settingsToggle = document.getElementById('settingsToggle');
    const settingsContent = document.getElementById('settingsContent');
    const settingsChevron = settingsToggle.querySelector('.settings-chevron');
    const loadDataBtn = document.getElementById('loadDataBtn');
    const resetSettingsBtn = document.getElementById('resetSettingsBtn');
    const toggleApiKeyBtn = document.getElementById('toggleApiKey');
    const apiKeyInput = document.getElementById('apiKeyInput');

    // Toggle settings panel
    settingsToggle.addEventListener('click', () => {
        const isOpen = settingsContent.classList.contains('open');
        if (isOpen) {
            settingsContent.classList.remove('open');
            settingsChevron.textContent = '▼';
        } else {
            settingsContent.classList.add('open');
            settingsChevron.textContent = '▲';
        }
    });

    // Load data with custom settings
    loadDataBtn.addEventListener('click', async () => {
        const suburb = document.getElementById('suburbInput').value.trim();
        const state = document.getElementById('stateInput').value;
        const apiKey = document.getElementById('apiKeyInput').value.trim();

        if (!suburb) {
            showError('Please enter a suburb name');
            return;
        }

        // Disable button during load
        loadDataBtn.disabled = true;
        loadDataBtn.textContent = '⏳ Loading...';

        await initDashboard(suburb, state, apiKey);

        // Re-enable button
        loadDataBtn.disabled = false;
        loadDataBtn.textContent = '🔄 Load Data';
    });

    // Reset to demo settings
    resetSettingsBtn.addEventListener('click', () => {
        document.getElementById('suburbInput').value = 'Belmont North';
        document.getElementById('stateInput').value = 'NSW';
        document.getElementById('apiKeyInput').value = 'test';

        // Reload with demo data
        loadDataBtn.click();
    });

    // Toggle API key visibility
    toggleApiKeyBtn.addEventListener('click', () => {
        const isPassword = apiKeyInput.type === 'password';
        apiKeyInput.type = isPassword ? 'text' : 'password';
        toggleApiKeyBtn.textContent = isPassword ? '🙈' : '👁️';
    });

    // Allow Enter key to load data
    ['suburbInput', 'stateInput', 'apiKeyInput'].forEach(id => {
        document.getElementById(id).addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                loadDataBtn.click();
            }
        });
    });
}

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    initSettingsPanel();
    initDashboard();
});

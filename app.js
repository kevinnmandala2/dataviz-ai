// DataViz AI - Application Logic
const COLORS = ['#a855f7', '#3b82f6', '#22c55e', '#f59e0b', '#f43f5e', '#06b6d4', '#ec4899', '#8b5cf6'];
const COLOR_MAP = { purple: '#a855f7', blue: '#3b82f6', green: '#22c55e', amber: '#f59e0b', rose: '#f43f5e', cyan: '#06b6d4' };

let parsedData = null;
let chartRecommendations = null;
let insights = null;
let currentChartType = 'bar';

// ===== DATA PARSING =====
function parseCSV(text) {
    const lines = text.trim().split('\n').filter(l => l.trim());
    if (lines.length < 2) return null;
    
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    const headers = lines[0].split(delimiter).map(h => h.trim().replace(/"/g, ''));
    const rows = [];
    
    for (let i = 1; i < lines.length; i++) {
        const vals = lines[i].split(delimiter).map(v => v.trim().replace(/"/g, ''));
        if (vals.length === headers.length) {
            const row = {};
            headers.forEach((h, j) => row[h] = vals[j]);
            rows.push(row);
        }
    }
    
    // Detect column types
    const columns = headers.map(h => {
        const values = rows.map(r => r[h]);
        const numericCount = values.filter(v => !isNaN(parseFloat(v)) && v !== '').length;
        const isNumeric = numericCount > values.length * 0.7;
        return {
            name: h,
            type: isNumeric ? 'numeric' : 'categorical',
            values: isNumeric ? values.map(v => parseFloat(v) || 0) : values,
            ...(isNumeric ? {
                min: Math.min(...values.map(v => parseFloat(v) || 0)),
                max: Math.max(...values.map(v => parseFloat(v) || 0)),
                avg: values.reduce((s, v) => s + (parseFloat(v) || 0), 0) / values.length,
                sum: values.reduce((s, v) => s + (parseFloat(v) || 0), 0)
            } : {})
        };
    });
    
    return { headers, rows, columns, rowCount: rows.length, colCount: headers.length };
}

// ===== PIPELINE AGENTS =====
const agents = [
    {
        id: 'agent1', name: 'Data Parser', model: 'mimo-v2.5-pro',
        desc: 'Parsing data structure, detecting types, cleaning values',
        color: 'purple',
        async run(data) {
            const text = document.getElementById('dataInput').value;
            parsedData = parseCSV(text);
            if (!parsedData) throw new Error('Could not parse data');
            return {
                summary: `Parsed ${parsedData.rowCount} rows × ${parsedData.colCount} columns`,
                details: parsedData.columns.map(c => `${c.name} (${c.type})`).join(', '),
                data: parsedData
            };
        }
    },
    {
        id: 'agent2', name: 'Chart Recommender', model: 'mimo-v2.5-pro',
        desc: 'Analyzing data patterns to recommend optimal chart types',
        color: 'blue',
        async run() {
            const numericCols = parsedData.columns.filter(c => c.type === 'numeric');
            const catCols = parsedData.columns.filter(c => c.type === 'categorical');
            const recommendations = [];
            
            if (catCols.length >= 1 && numericCols.length >= 1) {
                recommendations.push({ type: 'bar', label: 'Bar Chart', reason: 'Compares values across categories' });
            }
            if (numericCols.length >= 1 && parsedData.rowCount <= 12) {
                recommendations.push({ type: 'pie', label: 'Pie Chart', reason: 'Shows proportional distribution' });
            }
            if (numericCols.length >= 1 && parsedData.rowCount >= 3) {
                recommendations.push({ type: 'line', label: 'Line Chart', reason: 'Shows trends over data points' });
            }
            if (numericCols.length >= 2) {
                recommendations.push({ type: 'stacked', label: 'Stacked Bar', reason: 'Compares multiple metrics per category' });
            }
            
            if (recommendations.length === 0) {
                recommendations.push({ type: 'bar', label: 'Bar Chart', reason: 'Default visualization' });
            }
            
            chartRecommendations = recommendations;
            return { summary: `Recommended ${recommendations.length} chart types`, recommendations };
        }
    },
    {
        id: 'agent3', name: 'Insight Generator', model: 'mimo-v2.5-pro',
        desc: 'Discovering patterns, anomalies, and trends in the data',
        color: 'green',
        async run() {
            const numericCols = parsedData.columns.filter(c => c.type === 'numeric');
            const catCols = parsedData.columns.filter(c => c.type === 'categorical');
            const generated = [];
            
            numericCols.forEach(col => {
                const range = col.max - col.min;
                const variability = col.avg > 0 ? (range / col.avg * 100).toFixed(1) : 0;
                
                generated.push({
                    icon: '📈', title: `${col.name} Range Analysis`,
                    desc: `Values range from ${formatNum(col.min)} to ${formatNum(col.max)} with average ${formatNum(col.avg)}. Variability: ${variability}%.`,
                    value: `Avg: ${formatNum(col.avg)}`, color: 'purple'
                });
                
                // Find highest
                let maxIdx = 0;
                col.values.forEach((v, i) => { if (v > col.values[maxIdx]) maxIdx = i; });
                const labelCol = catCols[0];
                const label = labelCol ? labelCol.values[maxIdx] : `Row ${maxIdx + 1}`;
                
                generated.push({
                    icon: '🏆', title: `Peak ${col.name}`,
                    desc: `Highest ${col.name} is ${formatNum(col.max)} found at "${label}". This represents the top performer in the dataset.`,
                    value: `Max: ${formatNum(col.max)}`, color: 'amber'
                });
            });
            
            if (numericCols.length >= 2) {
                const c1 = numericCols[0], c2 = numericCols[1];
                const ratio = c1.sum / c2.sum;
                generated.push({
                    icon: '🔗', title: `${c1.name} vs ${c2.name} Correlation`,
                    desc: `The ratio between ${c1.name} and ${c2.name} is ${ratio.toFixed(2)}. ${ratio > 1 ? c1.name + ' exceeds ' + c2.name : c2.name + ' exceeds ' + c1.name} across the dataset.`,
                    value: `Ratio: ${ratio.toFixed(2)}`, color: 'blue'
                });
                
                // Trend analysis
                const firstHalf = c1.values.slice(0, Math.floor(c1.values.length / 2));
                const secondHalf = c1.values.slice(Math.floor(c1.values.length / 2));
                const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
                const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
                const trendPct = ((secondAvg - firstAvg) / firstAvg * 100).toFixed(1);
                
                generated.push({
                    icon: '📊', title: `${c1.name} Trend`,
                    desc: `Comparing first half (avg: ${formatNum(firstAvg)}) to second half (avg: ${formatNum(secondAvg)}), there's a ${Math.abs(trendPct)}% ${trendPct >= 0 ? 'increase' : 'decrease'}.`,
                    value: `${trendPct >= 0 ? '↑' : '↓'} ${Math.abs(trendPct)}%`, color: trendPct >= 0 ? 'green' : 'rose'
                });
            }
            
            insights = generated;
            return { summary: `Generated ${generated.length} insights`, insights: generated };
        }
    },
    {
        id: 'agent4', name: 'Visual Builder', model: 'mimo-v2.5-pro',
        desc: 'Rendering interactive chart visualizations',
        color: 'amber',
        async run() {
            return { summary: `Built ${chartRecommendations.length} visualizations`, chartCount: chartRecommendations.length };
        }
    }
];

function formatNum(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toFixed(n % 1 === 0 ? 0 : 1);
}

// ===== PIPELINE EXECUTION =====
async function runPipeline() {
    const text = document.getElementById('dataInput').value.trim();
    if (!text) { alert('Please enter data first'); return; }
    
    const btn = document.getElementById('analyzeBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Running Pipeline...';
    
    // Show pipeline panel
    document.getElementById('pipelinePanel').style.display = 'block';
    document.getElementById('pipelineStatus').textContent = 'Running...';
    document.getElementById('pipelineStatus').className = 'panel-badge running';
    
    // Build pipeline steps UI
    const stepsEl = document.getElementById('pipelineSteps');
    stepsEl.innerHTML = agents.map((a, i) => `
        <div class="pipeline-step" id="step-${i}">
            <div class="step-number">${i + 1}</div>
            <div class="step-content">
                <div class="step-title">${a.name}</div>
                <div class="step-desc">${a.desc}</div>
                <div class="step-output" id="step-output-${i}"></div>
            </div>
            <div class="step-status" id="step-status-${i}">Waiting</div>
        </div>
    `).join('');
    
    // Execute agents sequentially
    for (let i = 0; i < agents.length; i++) {
        const stepEl = document.getElementById(`step-${i}`);
        const statusEl = document.getElementById(`step-status-${i}`);
        const agentIndicator = document.getElementById(agents[i].id);
        
        stepEl.classList.add('active');
        statusEl.innerHTML = '<span class="spinner"></span>';
        agentIndicator.classList.add('active');
        
        try {
            await delay(800 + Math.random() * 700);
            const result = await agents[i].run();
            
            stepEl.classList.remove('active');
            stepEl.classList.add('done');
            statusEl.textContent = '✓ Complete';
            agentIndicator.classList.remove('active');
            agentIndicator.classList.add('done');
            
            const outputEl = document.getElementById(`step-output-${i}`);
            outputEl.textContent = result.summary + (result.details ? '\n' + result.details : '');
        } catch (err) {
            statusEl.textContent = '✗ Error';
            stepEl.classList.remove('active');
            alert(`Pipeline error at step ${i + 1}: ${err.message}`);
            btn.disabled = false;
            btn.innerHTML = 'Run AI Pipeline';
            return;
        }
    }
    
    document.getElementById('pipelineStatus').textContent = 'Complete';
    document.getElementById('pipelineStatus').className = 'panel-badge done';
    
    // Update data status
    document.getElementById('dataStatus').textContent = `${parsedData.rowCount} rows × ${parsedData.colCount} cols`;
    document.getElementById('dataStatus').className = 'panel-badge done';
    
    // Render charts and insights
    renderChartTypeSelector();
    renderCharts();
    renderInsights();
    
    document.getElementById('chartsSection').style.display = 'block';
    document.getElementById('insightsSection').style.display = 'block';
    
    btn.disabled = false;
    btn.innerHTML = 'Run AI Pipeline';
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ===== CHART RENDERING =====
function renderChartTypeSelector() {
    const el = document.getElementById('chartTypeSelector');
    el.innerHTML = chartRecommendations.map(r => `
        <button class="chart-type-btn ${r.type === currentChartType ? 'active' : ''}" 
                onclick="switchChart('${r.type}')">${r.label}</button>
    `).join('');
}

function switchChart(type) {
    currentChartType = type;
    renderChartTypeSelector();
    renderCharts();
}

function renderCharts() {
    const grid = document.getElementById('chartsGrid');
    grid.innerHTML = '';
    
    chartRecommendations.forEach(rec => {
        const card = document.createElement('div');
        card.className = 'chart-card';
        card.innerHTML = `
            <div class="chart-card-header">
                <span class="chart-card-title">${rec.label}</span>
                <span class="chart-card-type">${rec.type}</span>
            </div>
            <div class="chart-area" id="chart-${rec.type}"></div>
        `;
        grid.appendChild(card);
        
        setTimeout(() => {
            switch (rec.type) {
                case 'bar': renderBarChart(`chart-${rec.type}`); break;
                case 'pie': renderPieChart(`chart-${rec.type}`); break;
                case 'line': renderLineChart(`chart-${rec.type}`); break;
                case 'stacked': renderStackedChart(`chart-${rec.type}`); break;
            }
        }, 100);
    });
}

function renderBarChart(containerId) {
    const container = document.getElementById(containerId);
    const catCol = parsedData.columns.find(c => c.type === 'categorical');
    const numCol = parsedData.columns.find(c => c.type === 'numeric');
    if (!catCol || !numCol) return;
    
    const maxVal = Math.max(...numCol.values);
    const chart = document.createElement('div');
    chart.className = 'bar-chart';
    
    numCol.values.forEach((val, i) => {
        const pct = (val / maxVal * 100);
        const item = document.createElement('div');
        item.className = 'bar-item';
        item.innerHTML = `
            <div class="bar" style="height: ${pct}%; background: linear-gradient(180deg, ${COLORS[i % COLORS.length]}, ${COLORS[i % COLORS.length]}44);" 
                 data-value="${formatNum(val)}"></div>
            <span class="bar-label">${catCol.values[i]}</span>
        `;
        item.style.animationDelay = `${i * 0.1}s`;
        chart.appendChild(item);
    });
    
    container.appendChild(chart);
}

function renderPieChart(containerId) {
    const container = document.getElementById(containerId);
    const catCol = parsedData.columns.find(c => c.type === 'categorical');
    const numCol = parsedData.columns.find(c => c.type === 'numeric');
    if (!catCol || !numCol) return;
    
    const total = numCol.values.reduce((a, b) => a + b, 0);
    let cumAngle = 0;
    
    const wrapper = document.createElement('div');
    wrapper.className = 'pie-chart-container';
    
    // SVG pie
    let svg = `<svg class="pie-svg" viewBox="-1 -1 2 2">`;
    numCol.values.forEach((val, i) => {
        const angle = (val / total) * 360;
        const startAngle = cumAngle;
        cumAngle += angle;
        const endAngle = cumAngle;
        
        const startRad = (startAngle - 90) * Math.PI / 180;
        const endRad = (endAngle - 90) * Math.PI / 180;
        const x1 = Math.cos(startRad);
        const y1 = Math.sin(startRad);
        const x2 = Math.cos(endRad);
        const y2 = Math.sin(endRad);
        const large = angle > 180 ? 1 : 0;
        
        svg += `<path class="pie-slice" d="M 0 0 L ${x1} ${y1} A 1 1 0 ${large} 1 ${x2} ${y2} Z" 
                      fill="${COLORS[i % COLORS.length]}" style="animation: fadeUp 0.5s ease ${i * 0.1}s backwards"/>`;
    });
    svg += `</svg>`;
    
    // Legend
    let legend = '<div class="pie-legend">';
    numCol.values.forEach((val, i) => {
        const pct = (val / total * 100).toFixed(1);
        legend += `<div class="pie-legend-item">
            <span class="pie-legend-dot" style="background: ${COLORS[i % COLORS.length]}"></span>
            <span>${catCol.values[i]}: ${pct}% (${formatNum(val)})</span>
        </div>`;
    });
    legend += '</div>';
    
    wrapper.innerHTML = svg + legend;
    container.appendChild(wrapper);
}

function renderLineChart(containerId) {
    const container = document.getElementById(containerId);
    const catCol = parsedData.columns.find(c => c.type === 'categorical');
    const numCols = parsedData.columns.filter(c => c.type === 'numeric');
    if (!catCol || numCols.length === 0) return;
    
    const width = 600, height = 220, pad = 40;
    const allVals = numCols.flatMap(c => c.values);
    const maxVal = Math.max(...allVals);
    const minVal = Math.min(...allVals);
    const range = maxVal - minVal || 1;
    
    let svg = `<svg class="line-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">`;
    
    // Grid lines
    for (let i = 0; i <= 4; i++) {
        const y = pad + (height - 2 * pad) * i / 4;
        svg += `<line class="grid-line" x1="${pad}" y1="${y}" x2="${width - pad}" y2="${y}"/>`;
        svg += `<text class="line-label" x="${pad - 8}" y="${y + 4}" text-anchor="end">${formatNum(maxVal - range * i / 4)}</text>`;
    }
    
    // X labels
    catCol.values.forEach((label, i) => {
        const x = pad + (width - 2 * pad) * i / (catCol.values.length - 1 || 1);
        svg += `<text class="line-label" x="${x}" y="${height - 5}" text-anchor="middle">${label}</text>`;
    });
    
    // Lines
    numCols.forEach((col, ci) => {
        const points = col.values.map((v, i) => {
            const x = pad + (width - 2 * pad) * i / (col.values.length - 1 || 1);
            const y = pad + (height - 2 * pad) * (1 - (v - minVal) / range);
            return `${x},${y}`;
        });
        
        // Area fill
        const first = pad + ',' + (height - pad);
        const last = (pad + (width - 2 * pad) * (col.values.length - 1) / (col.values.length - 1 || 1)) + ',' + (height - pad);
        svg += `<polygon class="area-fill" points="${first} ${points.join(' ')} ${last}" fill="${COLORS[ci % COLORS.length]}"/>`;
        
        // Line
        svg += `<polyline class="data-line" points="${points.join(' ')}" stroke="${COLORS[ci % COLORS.length]}"/>`;
        
        // Points
        col.values.forEach((v, i) => {
            const x = pad + (width - 2 * pad) * i / (col.values.length - 1 || 1);
            const y = pad + (height - 2 * pad) * (1 - (v - minVal) / range);
            svg += `<circle class="data-point" cx="${x}" cy="${y}" r="4" fill="${COLORS[ci % COLORS.length]}" stroke="var(--bg-card)" stroke-width="2"/>`;
        });
    });
    
    svg += '</svg>';
    container.innerHTML = svg;
}

function renderStackedChart(containerId) {
    const container = document.getElementById(containerId);
    const catCol = parsedData.columns.find(c => c.type === 'categorical');
    const numCols = parsedData.columns.filter(c => c.type === 'numeric');
    if (!catCol || numCols.length < 2) return;
    
    const maxTotal = Math.max(...catCol.values.map((_, i) => numCols.reduce((s, c) => s + (c.values[i] || 0), 0)));
    
    const chart = document.createElement('div');
    chart.className = 'stacked-bar-chart';
    
    catCol.values.forEach((label, i) => {
        const item = document.createElement('div');
        item.className = 'stacked-bar-item';
        
        const total = numCols.reduce((s, c) => s + (c.values[i] || 0), 0);
        let segs = '';
        numCols.forEach((col, ci) => {
            const h = (col.values[i] / maxTotal * 100);
            segs += `<div class="stacked-segment" style="height: ${h}%; background: ${COLORS[ci % COLORS.length]};" 
                         title="${col.name}: ${formatNum(col.values[i])}"></div>`;
        });
        
        item.innerHTML = `
            <div class="stacked-bar" style="height: ${total / maxTotal * 100}%;">${segs}</div>
            <span class="stacked-label">${label}</span>
        `;
        chart.appendChild(item);
    });
    
    container.appendChild(chart);
}

// ===== INSIGHTS RENDERING =====
function renderInsights() {
    const grid = document.getElementById('insightsGrid');
    grid.innerHTML = '';
    
    insights.forEach((insight, i) => {
        const card = document.createElement('div');
        card.className = `insight-card ${insight.color}`;
        card.style.animationDelay = `${i * 0.1}s`;
        card.innerHTML = `
            <div class="insight-icon">${insight.icon}</div>
            <div class="insight-title">${insight.title}</div>
            <div class="insight-desc">${insight.desc}</div>
            <span class="insight-value">${insight.value}</span>
        `;
        grid.appendChild(card);
    });
}

// ===== TAB SWITCHING =====
function switchDataTab(tab) {
    document.querySelectorAll('.data-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.data-tab-content').forEach(t => t.classList.remove('active'));
    
    if (tab === 'paste') {
        document.querySelectorAll('.data-tab')[0].classList.add('active');
        document.getElementById('pasteTab').classList.add('active');
    } else {
        document.querySelectorAll('.data-tab')[1].classList.add('active');
        document.getElementById('uploadTab').classList.add('active');
    }
}

// ===== SAMPLE DATA =====
function loadSampleData() {
    document.getElementById('dataInput').value = `month,revenue,expenses,profit,customers
Jan,45000,32000,13000,1200
Feb,52000,35000,17000,1450
Mar,48000,33000,15000,1380
Apr,61000,38000,23000,1620
May,55000,36000,19000,1510
Jun,67000,41000,26000,1780
Jul,72000,43000,29000,1920
Aug,69000,42000,27000,1850
Sep,78000,45000,33000,2100
Oct,82000,47000,35000,2250
Nov,91000,51000,40000,2480
Dec,98000,54000,44000,2700`;
    switchDataTab('paste');
}

// ===== FILE UPLOAD =====
document.addEventListener('DOMContentLoaded', () => {
    const uploadZone = document.getElementById('uploadZone');
    const fileInput = document.getElementById('csvUpload');
    
    if (uploadZone) {
        uploadZone.addEventListener('click', () => fileInput.click());
        uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
        uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
        uploadZone.addEventListener('drop', e => {
            e.preventDefault();
            uploadZone.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
        });
    }
    
    if (fileInput) {
        fileInput.addEventListener('change', e => {
            if (e.target.files[0]) handleFile(e.target.files[0]);
        });
    }
});

function handleFile(file) {
    if (!file.name.endsWith('.csv')) { alert('Please upload a CSV file'); return; }
    const reader = new FileReader();
    reader.onload = e => {
        document.getElementById('dataInput').value = e.target.result;
        switchDataTab('paste');
        const info = document.getElementById('fileInfo');
        if (info) {
            info.style.display = 'flex';
            info.innerHTML = `<span>📄</span> ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        }
    };
    reader.readAsText(file);
}

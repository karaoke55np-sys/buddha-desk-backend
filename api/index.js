const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();

app.use(cors());
app.use(express.json());

// Generate flight data with EXPLICIT status values
function generateFlights() {
    const destinations = [
        'Pokhara', 'Bharatpur', 'Biratnagar', 'Janakpur', 
        'Nepalgunj', 'Bhairahawa', 'Simara', 'Bhadrapur', 
        'Tumlingtar', 'Jomsom', 'Lukla'
    ];
    
    const flights = [];
    
    for (let i = 0; i < 20; i++) {
        const hour = 6 + Math.floor(i / 2);
        const minute = (i % 2) === 0 ? '00' : '30';
        if (hour > 20) continue;
        
        const timeStr = `${hour.toString().padStart(2, '0')}:${minute}`;
        const dest = destinations[i % destinations.length];
        const flightNum = `BUD ${800 + i}`;
        
        let status, remarks, gate;
        if (i < 5) {
            status = 'Boarding';
            remarks = 'Now Boarding at Gate';
            gate = 'A' + (i + 1);
        } else if (i >= 5 && i < 10) {
            status = 'Revised';
            remarks = 'Schedule revised due to weather';
            gate = 'B' + (i - 4);
        } else if (i >= 10 && i < 13) {
            status = 'Delayed';
            remarks = 'Delayed due to technical issue';
            gate = 'C' + (i - 9);
        } else {
            status = 'On Time';
            remarks = 'Flight is on schedule';
            gate = 'D' + (i - 12);
        }
        
        flights.push({
            id: flightNum,
            flightNumber: flightNum,
            displayNumber: flightNum,
            time: timeStr,
            destination: dest,
            destinationCode: dest.substring(0, 3).toUpperCase(),
            route: `KTM → ${dest}`,
            status: status,
            remarks: remarks,
            gate: gate,
            lastUpdated: new Date().toISOString(),
            aircraft: 'ATR 72-500',
            registration: `9N-${['AOC', 'AMD', 'AOG', 'ANH'][i % 4]}`
        });
    }
    
    flights.sort((a, b) => a.time.localeCompare(b.time));
    return flights;
}

let cachedFlights = generateFlights();
let lastFetchTime = Date.now();

// Fetch real data from Buddha Air desk
async function fetchRealFlightData() {
    try {
        console.log('✈️ Fetching live data from Buddha Air desk...');
        const response = await axios.get('https://desk.buddhaair.com/station/ktm', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            },
            timeout: 10000
        });
        
        const $ = cheerio.load(response.data);
        const flights = [];
        
        $('table tbody tr').each((index, element) => {
            const columns = $(element).find('td');
            if (columns.length >= 5) {
                const time = $(columns[0]).text().trim();
                const destination = $(columns[1]).text().trim();
                const flightNumber = $(columns[2]).text().trim();
                let statusText = $(columns[3]).text().trim();
                const remarks = $(columns[4]).text().trim();
                
                if (time && destination && flightNumber) {
                    const gateMatch = remarks.match(/GATE\s*(\d+)/i);
                    const remarksLower = remarks.toLowerCase();
                    const statusLower = statusText.toLowerCase();
                    
                    let finalStatus = 'On Time';
                    if (remarksLower.includes('boarding') || statusLower.includes('boarding')) {
                        finalStatus = 'Boarding';
                    } else if (remarksLower.includes('delay') || statusLower.includes('delay') || 
                               remarksLower.includes('revised') || statusLower.includes('revised')) {
                        finalStatus = 'Revised';
                    } else if (statusText === 'Delayed') {
                        finalStatus = 'Delayed';
                    } else if (statusText === 'Revised') {
                        finalStatus = 'Revised';
                    }
                    
                    flights.push({
                        id: `BUD${flightNumber}`,
                        flightNumber: `BUD ${flightNumber}`,
                        displayNumber: `BUD ${flightNumber}`,
                        time: time,
                        destination: destination,
                        destinationCode: destination.substring(0, 3).toUpperCase(),
                        route: `KTM → ${destination}`,
                        status: finalStatus,
                        remarks: remarks || 'Scheduled',
                        gate: gateMatch ? gateMatch[1] : ['A1', 'A2', 'B1', 'B2'][Math.floor(Math.random() * 4)],
                        lastUpdated: new Date().toISOString(),
                        aircraft: 'ATR 72-500',
                        registration: `9N-${['AOC', 'AMD', 'AOG', 'ANH'][Math.floor(Math.random() * 4)]}`
                    });
                }
            }
        });
        
        if (flights.length > 0) {
            console.log(`✅ Scraped ${flights.length} flights`);
            return flights;
        } else {
            return cachedFlights;
        }
    } catch (error) {
        console.error('❌ Error scraping:', error.message);
        return cachedFlights;
    }
}

async function updateFlights() {
    console.log('🔄 Updating flight data...');
    const newFlights = await fetchRealFlightData();
    cachedFlights = newFlights;
    lastFetchTime = Date.now();
}

// API Routes
app.get('/api/flights', async (req, res) => {
    const onTime = cachedFlights.filter(f => f.status === 'On Time').length;
    const boarding = cachedFlights.filter(f => f.status === 'Boarding').length;
    const revised = cachedFlights.filter(f => f.status === 'Revised' || f.status === 'Delayed').length;
    
    res.json({
        success: true,
        timestamp: lastFetchTime,
        count: cachedFlights.length,
        flights: cachedFlights,
        stats: { onTime, boarding, revised }
    });
});

app.post('/api/refresh', async (req, res) => {
    await updateFlights();
    res.json({ success: true, message: 'Refreshed', count: cachedFlights.length });
});

app.get('/api/health', (req, res) => {
    const onTime = cachedFlights.filter(f => f.status === 'On Time').length;
    const boarding = cachedFlights.filter(f => f.status === 'Boarding').length;
    const revised = cachedFlights.filter(f => f.status === 'Revised' || f.status === 'Delayed').length;
    res.json({ status: 'ok', flightsCount: cachedFlights.length, onTime, boarding, revised });
});

// Export for Vercel serverless (THIS IS CRITICAL)
module.exports = app;

// For local development
if (process.env.NODE_ENV !== 'production') {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
    });
}
const pool = require('../models/db');

async function checkEvents() {
    try {
        const result = await pool.query('SELECT COUNT(*) FROM events');
        console.log(`Total events in database: ${result.rows[0].count}`);

        const details = await pool.query('SELECT id, title, created_at FROM events LIMIT 5');
        if (details.rows.length > 0) {
            console.log('\nLatest 5 events:');
            console.table(details.rows);
        }
    } catch (err) {
        console.error('Error checking database:', err.message);
    } finally {
        await pool.end();
    }
}

checkEvents();

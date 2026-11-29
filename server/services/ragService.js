const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { Pinecone } = require('@pinecone-database/pinecone');
const logger = require('../utils/logger');

let index = null;

function getIndex() {
    if (!index) {
        const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
        index = pc.index({ name: 'careslot-medical', namespace: 'ddxplus' });
    }
    return index;
}

async function retrieveContext(query, topK = 5) {
    try {
        if (!process.env.PINECONE_API_KEY) {
            return [];
        }

        const targetIndex = getIndex();

        let timeoutId;
        const timeoutPromise = new Promise((_, reject) => {
            timeoutId = setTimeout(() => reject(new Error('Pinecone request timed out after 5000ms')), 5000);
        });

        const searchPromise = targetIndex.documents.search({
            topK,
            scoreBy: [{ type: 'embed', fields: ['chunk_text'], query }],
            includeFields: ['title', 'risk', 'chunk_text'],
        });

        const res = await Promise.race([searchPromise, timeoutPromise]);
        clearTimeout(timeoutId);

        const matches = res?.matches || res?.documents || [];
        return matches.map((m) => ({
            title: m.title || '',
            risk: m.risk || '',
            score: m._score !== undefined ? m._score : (m.score !== undefined ? m.score : 0),
            text: m.chunk_text || m.text || '',
        }));
    } catch (err) {
        logger.error(`Pinecone retrieval failed: ${err.message}`);
        return [];
    }
}

function formatEvidence(items) {
    if (!Array.isArray(items) || items.length === 0) return '';
    return items
        .map((item) => `- ${item.title} (risk: ${item.risk}, similarity: ${Number(item.score).toFixed(2)})`)
        .join('\n');
}

module.exports = { retrieveContext, formatEvidence };

if (require.main === module) {
    retrieveContext('52-year-old male. chest pain spreading to left arm with sweating')
        .then((r) => {
            console.log('Normalized array:');
            console.log(JSON.stringify(r, null, 2));
            console.log('\nFormatted evidence:');
            console.log(formatEvidence(r));
        })
        .catch(console.error);
}

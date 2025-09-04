// netlify/functions/get-justpaste.js
// JustPaste URL'lerini yeniden oluşturma fonksiyonu

const https = require('https');
const querystring = require('querystring');
const { findCode, updateCode } = require('../utils/storage');

exports.handler = async (event, context) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Only POST method allowed' })
    };
  }

  try {
    const { device_code, machine_name, ip_address } = JSON.parse(event.body);

    if (!device_code) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Device code required' })
      };
    }

    // JustPaste.it'e yükle
    const justpasteUrl = await uploadToJustPaste(device_code, machine_name || 'Unknown', ip_address || 'Unknown');

    // Veritabanında güncelle
    const existingCode = findCode(device_code);
    if (existingCode) {
      updateCode(device_code, {
        justpaste_url: justpasteUrl,
        justpaste_status: 'success'
      });
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        device_code: device_code,
        justpaste_url: justpasteUrl,
        created_at: new Date().toISOString()
      })
    };

  } catch (error) {
    console.error('JustPaste error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: 'JustPaste upload failed: ' + error.message 
      })
    };
  }
};

function uploadToJustPaste(deviceCode, machineName, ipAddress) {
  return new Promise((resolve, reject) => {
    const content = `Device Code: ${deviceCode}\nMachine Name: ${machineName}\nGenerated: ${new Date().toISOString()}\nIP: ${ipAddress}`;
    
    const postData = querystring.stringify({
      'content': content,
      'title': `Device Code - ${machineName} - ${new Date().toLocaleDateString()}`
    });

    const options = {
      hostname: 'justpaste.it',
      port: 443,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          const urlMatch = data.match(/justpaste\.it\/([a-zA-Z0-9]+)/);
          if (urlMatch) {
            resolve(`https://justpaste.it/${urlMatch[1]}`);
            return;
          }
          
          if (res.headers.location) {
            resolve(res.headers.location);
            return;
          }
          
          reject(new Error('Could not extract JustPaste URL from response'));
        } catch (error) {
          reject(error);
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.write(postData);
    req.end();
  });
}
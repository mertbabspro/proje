const https = require('https');
const querystring = require('querystring');
const { addCode, findCode, updateCode } = require('../utils/storage');

exports.handler = async (event, context) => {
  // CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  // OPTIONS request (CORS preflight)
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: ''
    };
  }

  // Sadece POST isteklerini kabul et
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Only POST method allowed' })
    };
  }

  try {
    // Form data'yı parse et
    const params = querystring.parse(event.body);
    const deviceCode = params.device_code;
    const machineName = params.machine_name || 'Unknown';
    const timestamp = params.timestamp || new Date().toISOString();

    // Gerekli alanları kontrol et
    if (!deviceCode) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Device code is required' })
      };
    }

    // IP ve diğer bilgileri al
    const ipAddress = event.headers['x-forwarded-for'] || event.headers['x-real-ip'] || 'Unknown';
    const userAgent = event.headers['user-agent'] || 'Unknown';

    // Mevcut kodu kontrol et
    const existingCode = findCode(deviceCode);
    
    let action;
    if (existingCode) {
      // Mevcut kayıt varsa güncelle
      updateCode(deviceCode, {
        machine_name: machineName,
        ip_address: ipAddress,
        user_agent: userAgent,
        updated_at: new Date().toISOString(),
        access_count: (existingCode.access_count || 0) + 1
      });
      action = 'updated';
    } else {
      // Yeni kayıt ekle
      const newCode = {
        device_code: deviceCode,
        machine_name: machineName,
        ip_address: ipAddress,
        user_agent: userAgent,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        access_count: 1,
        is_active: true,
        justpaste_url: null
      };
      addCode(newCode);
      action = 'created';
    }

    // JustPaste.it'e yükleme işlemi
    let justpasteUrl = null;
    try {
      justpasteUrl = await uploadToJustPaste(deviceCode, machineName, ipAddress);
      
      // JustPaste URL'sini kaydet
      if (justpasteUrl) {
        updateCode(deviceCode, {
          justpaste_url: justpasteUrl,
          justpaste_status: 'success'
        });
      }
    } catch (error) {
      console.log('JustPaste upload failed:', error.message);
      // JustPaste hatası olsa da devam et
      updateCode(deviceCode, {
        justpaste_status: 'failed'
      });
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        action: action,
        device_code: deviceCode,
        justpaste_url: justpasteUrl,
        timestamp: new Date().toISOString()
      })
    };

  } catch (error) {
    console.error('Error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Internal server error: ' + error.message })
    };
  }
};

// JustPaste.it'e yükleme fonksiyonu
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
          // URL'yi HTML'den çıkarmaya çalış
          const urlMatch = data.match(/justpaste\.it\/([a-zA-Z0-9]+)/);
          if (urlMatch) {
            resolve(`https://justpaste.it/${urlMatch[1]}`);
            return;
          }
          
          // Location header'ı kontrol et
          if (res.headers.location) {
            resolve(res.headers.location);
            return;
          }
          
          // Başarısız
          reject(new Error('Could not extract JustPaste URL'));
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
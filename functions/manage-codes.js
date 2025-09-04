const { deviceCodes, getActiveCodes, deleteCode } = require('../utils/storage');

exports.handler = async (event, context) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Content-Type': 'application/json'
  };

  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  const { action, code, limit = '100' } = event.queryStringParameters || {};

  try {
    switch (action) {
      
      case 'list':
        // Kodları listele
        const activeCodes = getActiveCodes()
          .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
          .slice(0, parseInt(limit));
          
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            codes: activeCodes,
            total: activeCodes.length,
            all_codes_count: getActiveCodes().length
          })
        };

      case 'search':
        // Kod ara
        if (!code) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Search code parameter required' })
          };
        }
        
        const searchResults = getActiveCodes().filter(item => 
          item.device_code.toLowerCase().includes(code.toLowerCase()) ||
          item.machine_name.toLowerCase().includes(code.toLowerCase())
        );
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            codes: searchResults,
            found: searchResults.length,
            search_term: code
          })
        };

      case 'delete':
        // Kod sil/deaktif et
        if (!code) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Code parameter required for deletion' })
          };
        }
        
        const success = deleteCode(code);
        if (!success) {
          return {
            statusCode: 404,
            headers,
            body: JSON.stringify({ error: 'Code not found' })
          };
        }
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            message: 'Code deactivated successfully',
            code: code
          })
        };

      case 'stats':
        // İstatistikler
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        
        const activeCodesForStats = getActiveCodes();
        
        const stats = {
          total_active: activeCodesForStats.length,
          total_all: deviceCodes.length,
          today: activeCodesForStats.filter(item => {
            const createdDate = new Date(item.created_at);
            return createdDate >= today;
          }).length,
          this_week: activeCodesForStats.filter(item => {
            const createdDate = new Date(item.created_at);
            return createdDate >= weekAgo;
          }).length,
          justpaste_success: activeCodesForStats.filter(item => 
            item.justpaste_status === 'success'
          ).length,
          justpaste_failed: activeCodesForStats.filter(item => 
            item.justpaste_status === 'failed'
          ).length
        };
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            stats: stats,
            generated_at: new Date().toISOString()
          })
        };

      case 'cleanup':
        // Eski kayıtları temizle (30 günden eski)
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        let cleanedCount = 0;
        
        deviceCodes.forEach(item => {
          const createdDate = new Date(item.created_at);
          if (createdDate < thirtyDaysAgo && item.is_active) {
            item.is_active = false;
            item.cleanup_date = new Date().toISOString();
            cleanedCount++;
          }
        });
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            message: `${cleanedCount} old codes cleaned up`,
            cleaned_count: cleanedCount
          })
        };

      case 'export':
        // JSON export
        const exportData = {
          export_date: new Date().toISOString(),
          total_codes: deviceCodes.length,
          active_codes: getActiveCodes().length,
          codes: getActiveCodes()
        };
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(exportData)
        };

      default:
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Invalid action specified' })
        };
    }

  } catch (error) {
    console.error('Manage codes error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Internal server error: ' + error.message })
    };
  }
};
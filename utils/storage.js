// Netlify fonksiyonları arasında paylaşılan storage
let deviceCodes = [];

module.exports = {
  deviceCodes,
  addCode: (code) => deviceCodes.push(code),
  findCode: (deviceCode) => deviceCodes.find(code => code.device_code === deviceCode),
  updateCode: (deviceCode, updates) => {
    const index = deviceCodes.findIndex(code => code.device_code === deviceCode);
    if (index !== -1) {
      deviceCodes[index] = { ...deviceCodes[index], ...updates };
      return deviceCodes[index];
    }
    return null;
  },
  getActiveCodes: () => deviceCodes.filter(code => code.is_active),
  deleteCode: (deviceCode) => {
    const index = deviceCodes.findIndex(code => code.device_code === deviceCode);
    if (index !== -1) {
      deviceCodes[index].is_active = false;
      deviceCodes[index].deleted_at = new Date().toISOString();
      return true;
    }
    return false;
  }
};
function buildVisaForm(userData) {
  return {
    fullName: userData.fullName || "",
    nationality: userData.nationality || "",
    destinationCountry: userData.destinationCountry || "",
    purpose: userData.purpose || "",
    duration: userData.duration || "",
    passportNumber: userData.passportNumber || "",
  };
}

function getOfflineProcess(country) {
  return `For ${country}, online visa applications might not be available. 
Visit the nearest embassy or consulate. 
Carry required documents like your passport, photos, filled application form, proof of stay, and travel purpose.`;
}

module.exports = { buildVisaForm, getOfflineProcess };

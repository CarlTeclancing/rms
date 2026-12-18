const fs = require('node:fs');
const file = 'mobile/App.js';
let text = fs.readFileSync(file, 'utf8');
text = "import DeliveryPortal from './src/DeliveryPortal';\n" + text;
const start = text.indexOf("  if (appMode === 'driver') {\r\n    return (");
const end = text.indexOf('\n  return (\n', start);
// Preserve this file's existing CRLF convention when finding the customer render.
const renderEnd = end < 0 ? text.indexOf('\r\n  return (\r\n', start) : end;
if (start < 0 || renderEnd < 0) throw new Error('Driver render boundary not found');
text = text.slice(0, start) + "  if (appMode === 'driver') return <SafeAreaView style={styles.safe}><DeliveryPortal language={language} onCustomerMode={openCustomerMode} /></SafeAreaView>;\r\n" + text.slice(renderEnd);
const gateStart = text.indexOf('function DriverGate(');
const nextFunction = text.indexOf('\nexport default ', gateStart);
// Old driver components end immediately before the App component (inspect before removing).
if (gateStart >= 0 && nextFunction > gateStart) text = text.slice(0, gateStart) + text.slice(nextFunction + 1);
fs.writeFileSync(file, text);
const controller = 'backend/src/controllers/public.controller.js';
text = fs.readFileSync(controller, 'utf8');
const oldStart = text.indexOf('export const listDeliveryAgents =');
const oldEnd = text.indexOf('export const listReservations =', oldStart);
if (oldStart < 0 || oldEnd < 0) throw new Error('Legacy controller boundary not found');
text = text.slice(0, oldStart) + text.slice(oldEnd);
fs.writeFileSync(controller, text);

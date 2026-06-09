export const EMAILJS_PUBLIC_KEY = 'gDVRY-RrfRUMNQEGy';
export const EMAILJS_SERVICE_ID = 'service_lbwpjpp';
export const EMAILJS_TEMPLATE_ID = 'template_k2291xB';

export function isEmailJsConfigured() {
  return Boolean(EMAILJS_PUBLIC_KEY && EMAILJS_SERVICE_ID && EMAILJS_TEMPLATE_ID);
}

export async function sendDevicePasscodeEmail({ toEmail, passcode, adminId, deviceName, location }) {
  if (!isEmailJsConfigured()) {
    throw new Error('Email service is not available. Please share the pass code manually.');
  }

  if (!toEmail) {
    throw new Error('No email address was provided for this device request.');
  }

  const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID,
      template_id: EMAILJS_TEMPLATE_ID,
      user_id: EMAILJS_PUBLIC_KEY,
      template_params: {
        to_email: toEmail,
        passcode,
        admin_id: adminId,
        device_name: deviceName || 'Voter Device',
        location: location || 'Not specified',
        app_name: 'Ark SmartVote'
      }
    })
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    console.warn('EmailJS send failed:', text);
    throw new Error('The device was verified, but the email could not be sent. Please share the pass code manually.');
  }

  return true;
}

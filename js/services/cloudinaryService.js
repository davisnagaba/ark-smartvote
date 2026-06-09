export const CLOUDINARY_CLOUD_NAME = 'dsapjnccc';

export const CLOUDINARY_UPLOAD_PRESET = 'ark-smartvote';

export async function uploadCandidatePhoto(file) {
  if (!file || !file.name) return '';

  if (!file.type.startsWith('image/')) {
    throw new Error('Candidate photo must be an image file.');
  }

  if (file.size > 3 * 1024 * 1024) {
    throw new Error('Candidate photo must be below 3MB.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', 'ark-smartvote/candidates');

  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
    method: 'POST',
    body: formData
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const cloudinaryMessage = result?.error?.message || 'Candidate photo upload failed.';
    console.warn('Cloudinary upload error:', cloudinaryMessage);
    throw new Error('Candidate photo could not be uploaded. Please try another image or contact the system administrator.');
  }

  return result.secure_url || result.url || '';
}

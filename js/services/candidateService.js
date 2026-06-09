import { getArray, listenArray, pushValue, updateValue, removeValue } from '../firebase/database.js';
import { validateCandidate } from '../utils/validators.js';
import { uploadCandidatePhoto } from './cloudinaryService.js';

export function listenCandidates(electionId, callback) { return listenArray(`candidates/${electionId}`, callback); }
export async function getCandidates(electionId) { return getArray(`candidates/${electionId}`); }

export async function createCandidate(electionId, data, photoFile = null) {
  const candidate = {
    fullName: data.fullName,
    class: data.class || '',
    stream: data.stream || '',
    photoUrl: '',
    photoStatus: photoFile ? 'uploading' : 'none',
    positionId: data.positionId,
    electionId
  };
  validateCandidate(candidate);
  const id = await pushValue(`candidates/${electionId}`, candidate);

  let uploadPromise = Promise.resolve('');
  if (photoFile) {
    uploadPromise = uploadCandidatePhoto(photoFile)
      .then(photoUrl => updateValue(`candidates/${electionId}/${id}`, { photoUrl, photoStatus: 'uploaded' }).then(() => photoUrl))
      .catch(async error => {
        await updateValue(`candidates/${electionId}/${id}`, { photoStatus: 'failed', photoError: error.message });
        throw error;
      });
  }
  return { id, uploadPromise };
}

export async function updateCandidate(electionId, id, data, photoFile = null) {
  const payload = { ...data };
  delete payload.photo;
  if (photoFile) {
    await updateValue(`candidates/${electionId}/${id}`, { photoStatus: 'uploading' });
    payload.photoUrl = await uploadCandidatePhoto(photoFile);
    payload.photoStatus = 'uploaded';
  }
  return updateValue(`candidates/${electionId}/${id}`, payload);
}

export async function deleteCandidate(electionId, id) { return removeValue(`candidates/${electionId}/${id}`); }

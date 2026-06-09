import { uploadCandidatePhoto as uploadToCloudinary } from '../services/cloudinaryService.js';

export async function uploadCandidatePhoto(electionId, file) {
  return uploadToCloudinary(file);
}

export async function deleteFileByUrl(url) {
  return false;
}

import { useEffect } from 'react';
import JSZip from 'jszip';

function Uploader({ gapi, accessToken, uploadData, onProgress, onSuccess, onError }) {

    useEffect(() => {
        const { uploadId, gameName, coverImage, filesToUpload } = uploadData;

        const findOrCreateFolder = async (folderName) => {
            if (!gapi) throw new Error("La API de Google no está lista.");

            const response = await gapi.client.drive.files.list({
                q: `mimeType='application/vnd.google-apps.folder' and name='${folderName}' and trashed=false`,
                fields: 'files(id)',
                headers: { 'Authorization': `Bearer ${accessToken}` }
            });

            if (response.result.files.length > 0) {
                return response.result.files[0].id;
            } else {
                const folderMetadata = {
                    name: folderName,
                    mimeType: 'application/vnd.google-apps.folder',
                };
                const createResponse = await gapi.client.drive.files.create({
                    resource: folderMetadata,
                    fields: 'id',
                    headers: { 'Authorization': `Bearer ${accessToken}` }
                });
                return createResponse.result.id;
            }
        };

        const executeUpload = async () => {
            try {
                if (!filesToUpload || !gapi) throw new Error("Datos de subida incompletos.");

                // 1. Comprimir la carpeta
                const zip = new JSZip();
                const rootFolder = zip.folder(gameName);
                Array.from(filesToUpload).forEach(file => {
                    rootFolder.file(file.webkitRelativePath, file);
                });
                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const fileName = `${gameName}.zip`;

                // 2. Encontrar o crear la carpeta "BUP"
                const folderId = await findOrCreateFolder('BUP', accessToken);

                // 3. Subir el archivo a la carpeta
                const metadata = {
                    name: fileName,
                    parents: [folderId],
                    description: 'Backup creado con Backupper App',
                    appProperties: {
                        cover: coverImage
                    }
                };
                const form = new FormData();
                form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
                form.append('file', zipBlob);

                const xhr = new XMLHttpRequest();
                xhr.open('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart');
                xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);

                xhr.upload.onprogress = (event) => {
                    if (event.lengthComputable) {
                        const progress = Math.round((event.loaded / event.total) * 100);
                        onProgress(uploadId, progress);
                    }
                };

                xhr.onload = () => {
                    if (xhr.status === 200) {
                        const result = JSON.parse(xhr.response);
                        onSuccess(uploadId, { ...result, name: fileName, size: zipBlob.size, cover: coverImage, description: metadata.description });
                    } else {
                        onError(uploadId, new Error(xhr.responseText), xhr.status);
                    }
                };

                xhr.onerror = () => {
                    onError(uploadId, new Error('Error de red durante la subida.'));
                };

                xhr.send(form);

            } catch (error) {
                onError(uploadId, error);
            }
        };

        executeUpload();

    }, [gapi, accessToken, uploadData, onProgress, onSuccess, onError]);

    return null; // Este componente no renderiza nada
}

export default Uploader;
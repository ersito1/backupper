import React, { useState, useRef } from 'react';
import '../stylesheets/Selection-menu.css';

function SelectionMenu({ onFolderSelect }) {
    const [isOpen, setIsOpen] = useState(false);
    const fileInputRef = useRef(null);

    const toggleMenu = () => {
        setIsOpen(!isOpen);
    };

    const handleLoadGame = () => {
        // Simula un clic en el input de tipo 'file'
        fileInputRef.current.click();
    };

    const onFileChange = async (event) => {
        // Aquí puedes manejar los archivos/carpetas seleccionados
        const files = event.target.files;
        if (files.length > 0) {
            console.log(`Comprimiendo ${files.length} archivos...`);

            // Extraemos el nombre de la carpeta base
            const rootFolderName = files[0].webkitRelativePath.split('/')[0];
            const folderPath = files[0].webkitRelativePath.split('/')[0];

            // Calculamos el tamaño total
            const totalSize = Array.from(files).reduce((acc, file) => acc + file.size, 0);

            // Llamamos a la función del padre con los datos de la carpeta
            onFolderSelect({
                path: folderPath,
                name: rootFolderName,
                size: totalSize,
                files: files,
            });
        }
        // Cierra el menú después de seleccionar
        setIsOpen(false);
    };

    return (
        <div className="selection-menu">
            <div className={`menu-options ${isOpen ? 'open' : ''}`}>
                <button className="menu-button" onClick={handleLoadGame}>Cargar Partida</button>
            </div>
            <button className="plus-btn" onClick={toggleMenu}>
                {isOpen ? '−' : '+'}
            </button>
            {/* Este es el input oculto que se activará */}
            <input
                type="file"
                ref={fileInputRef}
                onChange={onFileChange}
                style={{ display: 'none' }}
                webkitdirectory="true" // Permite seleccionar carpetas
            />
        </div>
    );
}
export default SelectionMenu;
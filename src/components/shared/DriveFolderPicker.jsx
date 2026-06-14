import React, { useState, useEffect } from 'react';
import { listDriveFolders, createDriveFolder } from '../../lib/driveService';

/**
 * Modal component for selecting a Google Drive folder.
 *
 * @param {boolean} isOpen - Controls modal visibility
 * @param {Function} onClose - Callback to close the modal
 * @param {Function} onSelect - Callback with selected folder { id, name }
 * @param {string} accessToken - Google Drive access token
 * @param {string} title - Modal title (default: "Choose a Drive folder")
 */
const DriveFolderPicker = ({
    isOpen,
    onClose,
    onSelect,
    accessToken,
    title = 'Choose a Drive folder',
}) => {
    // State
    const [folders, setFolders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [showNewFolderInput, setShowNewFolderInput] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');
    const [creating, setCreating] = useState(false);

    // Fetch folders when modal opens
    useEffect(() => {
        if (!isOpen || !accessToken) return;

        const fetchFolders = async () => {
            setLoading(true);
            setError(null);
            try {
                const data = await listDriveFolders(accessToken);
                setFolders(data);
            } catch (err) {
                console.error('Failed to load folders:', err);
                setError('Failed to load folders. Please try again.');
            } finally {
                setLoading(false);
            }
        };

        fetchFolders();

        // Reset new folder UI when modal opens
        setShowNewFolderInput(false);
        setNewFolderName('');
    }, [isOpen, accessToken]);

    // Handle folder selection
    const handleSelectFolder = (folder) => {
        onSelect({ id: folder.id, name: folder.name });
        onClose();
    };

    // Handle creating a new folder
    const handleCreateFolder = async () => {
        if (!newFolderName.trim()) return;

        setCreating(true);
        try {
            const newFolder = await createDriveFolder(accessToken, newFolderName.trim());
            // Add to existing list
            setFolders((prev) => [newFolder, ...prev]);
            setShowNewFolderInput(false);
            setNewFolderName('');
        } catch (err) {
            console.error('Failed to create folder:', err);
            setError('Failed to create folder. Please try again.');
        } finally {
            setCreating(false);
        }
    };

    // Handle cancel button (just closes)
    const handleCancel = () => {
        onClose();
    };

    // Handle overlay click to close
    const handleOverlayClick = (e) => {
        if (e.target === e.currentTarget) {
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            onClick={handleOverlayClick}
        >
            <div className="w-full max-w-md rounded-xl bg-gray-800 p-4 shadow-xl">
                {/* Header */}
                <h2 className="mb-4 text-lg font-semibold text-white">{title}</h2>

                {/* New folder button / input */}
                {!showNewFolderInput ? (
                    <button
                        onClick={() => setShowNewFolderInput(true)}
                        className="mb-4 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700"
                    >
                        + New folder
                    </button>
                ) : (
                    <div className="mb-4 space-y-2">
                        <input
                            type="text"
                            value={newFolderName}
                            onChange={(e) => setNewFolderName(e.target.value)}
                            placeholder="Folder name"
                            className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-1.5 text-sm text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            autoFocus
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCreateFolder();
                            }}
                        />
                        <div className="flex gap-2">
                            <button
                                onClick={handleCreateFolder}
                                disabled={creating}
                                className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:opacity-50"
                            >
                                {creating ? 'Creating...' : 'Create'}
                            </button>
                            <button
                                onClick={() => {
                                    setShowNewFolderInput(false);
                                    setNewFolderName('');
                                }}
                                className="rounded-md bg-gray-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-gray-700"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                )}

                {/* Error message */}
                {error && (
                    <div className="mb-4 rounded-md bg-red-900/50 p-2 text-sm text-red-200">
                        {error}
                    </div>
                )}

                {/* Folder list */}
                {loading ? (
                    <div className="flex justify-center py-8">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-500 border-t-white"></div>
                    </div>
                ) : folders.length === 0 ? (
                    <div className="py-8 text-center text-gray-400">
                        No folders found. Click "New folder" to create one.
                    </div>
                ) : (
                    <div className="max-h-96 overflow-y-auto">
                        {folders.map((folder) => (
                            <div
                                key={folder.id}
                                onClick={() => handleSelectFolder(folder)}
                                className="flex cursor-pointer items-center gap-2 rounded-md p-2 transition hover:bg-gray-700"
                            >
                                <span className="text-xl">📁</span>
                                <span className="text-white">{folder.name}</span>
                            </div>
                        ))}
                    </div>
                )}

                {/* Footer */}
                <div className="mt-4 flex justify-end">
                    <button
                        onClick={handleCancel}
                        className="rounded-md bg-gray-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-700"
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DriveFolderPicker;
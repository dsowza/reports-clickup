import React from 'react';

interface HelpModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
    if (!isOpen) {
        return null;
    }

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-3xl w-full relative max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-gray-800 text-3xl font-bold">&times;</button>
                <h2 className="text-2xl font-bold mb-6 text-gray-800">Como Obter suas Chaves de API</h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div>
                        <h3 className="text-xl font-semibold mb-3 text-blue-600">ClickUp API Key</h3>
                        <ol className="list-decimal list-inside space-y-2 text-gray-700">
                            <li>Acesse sua conta ClickUp.</li>
                            <li>Clique no seu **avatar** no canto inferior esquerdo.</li>
                            <li>Vá para **"My Settings"**.</li>
                            <li>No menu à esquerda, clique em **"Apps"**.</li>
                            <li>Sua **"API Token"** estará visível. Clique para copiar e cole no campo correspondente.</li>
                        </ol>
                    </div>
                    <div>
                        <h3 className="text-xl font-semibold mb-3 text-indigo-600">Gemini API Key</h3>
                         <ol className="list-decimal list-inside space-y-2 text-gray-700">
                            <li>Acesse o <a href="https://aistudio.google.com/" target="_blank" rel="noopener noreferrer" className="text-indigo-500 hover:underline">**Google AI Studio**</a>.</li>
                            <li>Faça login com sua conta Google.</li>
                            <li>No menu à esquerda, clique em **"Get API key"**.</li>
                            <li>Clique no botão **"Create API key in new project"**.</li>
                            <li>Uma chave será gerada. Clique para copiar e cole no campo correspondente.</li>
                        </ol>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default HelpModal;


import React from 'react';

interface LoaderProps {
    message: string;
}

const Loader: React.FC<LoaderProps> = ({ message }) => {
    return (
        <div className="flex justify-center items-center flex-col my-4">
            <div className="border-5 border-solid border-gray-200 border-t-blue-500 rounded-full w-12 h-12 animate-spin"></div>
            <p className="mt-3 text-gray-600">{message}</p>
        </div>
    );
};

export default Loader;

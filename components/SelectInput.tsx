
import React from 'react';

interface Option {
    value: string;
    label: string;
}

interface SelectInputProps {
    id: string;
    label: string;
    value: string;
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
    options: Option[];
    placeholder: string;
    disabled?: boolean;
    className?: string;
}

const SelectInput: React.FC<SelectInputProps> = ({ id, label, value, onChange, options, placeholder, disabled = false, className = '' }) => {
    return (
        <div className={className}>
            <label htmlFor={id} className="block text-sm font-medium text-gray-700">{label}</label>
            <select
                id={id}
                value={value}
                onChange={onChange}
                disabled={disabled}
                className="mt-1 block w-full p-2 border border-gray-300 rounded-lg shadow-sm focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
            >
                <option value="">{placeholder}</option>
                {options.map(option => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default SelectInput;

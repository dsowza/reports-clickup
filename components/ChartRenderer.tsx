import React, { useRef, useEffect } from 'react';
import type { ChartData } from '../types';

declare global {
    interface Window {
        Chart: any;
    }
}

interface ChartRendererProps {
    chartData: ChartData;
}

const ChartRenderer: React.FC<ChartRendererProps> = ({ chartData }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const chartRef = useRef<any>(null);

    useEffect(() => {
        if (!canvasRef.current) return;

        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;

        // Destroy previous chart instance if it exists
        if (chartRef.current) {
            chartRef.current.destroy();
        }

        const chartColors = {
            pie: [
                'rgba(54, 162, 235, 0.8)',
                'rgba(255, 99, 132, 0.8)',
                'rgba(255, 206, 86, 0.8)',
                'rgba(75, 192, 192, 0.8)',
                'rgba(153, 102, 255, 0.8)',
                'rgba(255, 159, 64, 0.8)',
                'rgba(199, 199, 199, 0.8)',
            ],
            bar: 'rgba(54, 162, 235, 0.6)',
            line: 'rgba(75, 192, 192, 0.2)', // Area under line
            lineBorder: 'rgba(75, 192, 192, 1)', // The line itself
        };

        const enhancedData = {
            ...chartData.data,
            datasets: chartData.data.datasets.map(dataset => {
                const newDataset = { ...dataset };

                if (chartData.type === 'pie' || chartData.type === 'doughnut') {
                    newDataset.backgroundColor = newDataset.backgroundColor || chartColors.pie;
                    newDataset.borderColor = newDataset.borderColor || '#ffffff';
                    newDataset.borderWidth = newDataset.borderWidth ?? 1;
                } else if (chartData.type === 'line') {
                    newDataset.backgroundColor = newDataset.backgroundColor || chartColors.line;
                    newDataset.borderColor = newDataset.borderColor || chartColors.lineBorder;
                    newDataset.borderWidth = newDataset.borderWidth ?? 2;
                    // @ts-ignore
                    newDataset.fill = newDataset.fill ?? true;
                    // @ts-ignore
                    newDataset.tension = newDataset.tension ?? 0.1;
                } else { // bar and others
                    newDataset.backgroundColor = newDataset.backgroundColor || chartColors.bar;
                    newDataset.borderColor = newDataset.borderColor || '#ffffff';
                    newDataset.borderWidth = newDataset.borderWidth ?? 1;
                }
                
                return newDataset;
            })
        };
        
        const chartOptions = {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'top' as const,
                },
                title: {
                    display: false, // Title is rendered as a separate h3
                }
            }
        };

        chartRef.current = new window.Chart(ctx, {
            type: chartData.type,
            data: enhancedData,
            options: chartOptions,
        });

        // Cleanup function to destroy the chart on component unmount
        return () => {
            if (chartRef.current) {
                chartRef.current.destroy();
            }
        };
    }, [chartData]);

    return (
        <div className="my-6 p-4 border rounded-lg bg-gray-50">
            <h3 className="text-lg font-semibold text-center mb-4">{chartData.title}</h3>
            <div className="relative h-64 md:h-80">
                 <canvas ref={canvasRef}></canvas>
            </div>
        </div>
    );
};

export default ChartRenderer;

import React, { useRef, useEffect } from 'react';
import type { EquationCoefficients, Solution } from '../types';

interface GraphCanvasProps {
  eq1: EquationCoefficients;
  eq2: EquationCoefficients;
  solution: Solution;
}

const GraphCanvas: React.FC<GraphCanvasProps> = ({ eq1, eq2, solution }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationFrameId = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawGraph = () => {
      const rect = container.getBoundingClientRect();
      
      if(rect.width === 0 || rect.height === 0) return;

      canvas.width = rect.width;
      canvas.height = rect.height;

      const { width, height } = canvas;
      if (width === 0 || height === 0) return;

      // Collect all important points to determine the view boundary
      const points: {x: number, y: number}[] = [];
      
      const addIntercepts = (eq: EquationCoefficients | null) => {
          if (!eq) return;
          const { a, b, c } = eq;
          // Add Y-intercept
          if (b !== 0) points.push({ x: 0, y: c / b });
          // Add X-intercept
          if (a !== 0) points.push({ x: c / a, y: 0 });
      };

      addIntercepts(eq1);
      addIntercepts(eq2);

      // Add solution point if it exists
      if (solution?.type === 'unique' && solution.x !== undefined && solution.y !== undefined) {
          points.push({ x: solution.x, y: solution.y });
      }

      // Determine the maximum absolute coordinate value from all points
      let maxAbs = 10; // Default view range if no points
      if (points.length > 0) {
        const validPoints = points.filter(p => isFinite(p.x) && isFinite(p.y));
        if (validPoints.length > 0) {
            const maxAbsX = Math.max(...validPoints.map(p => Math.abs(p.x)));
            const maxAbsY = Math.max(...validPoints.map(p => Math.abs(p.y)));
            maxAbs = Math.max(maxAbsX, maxAbsY, 5); // Ensure a minimum range of 5
        }
      }

      // Create a symmetrical view boundary with some padding
      const viewBoundary = maxAbs * 1.25;
      const minX = -viewBoundary;
      const maxX = viewBoundary;
      const minY = -viewBoundary;
      const maxY = viewBoundary;

      const rangeX = maxX - minX;
      const rangeY = maxY - minY;
      
      const mapX = (worldX: number) => (worldX - minX) / rangeX * width;
      const mapY = (worldY: number) => height - (worldY - minY) / rangeY * height;


      // --- Dark Theme Colors ---
      ctx.fillStyle = '#282c34'; // Panel background
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = '#444851'; // Grid lines
      ctx.fillStyle = '#abb2bf'; // Text color
      ctx.lineWidth = 1;
      ctx.font = `12px 'Inter'`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const getNiceStep = (range: number, pixels: number) => {
          const maxSteps = pixels / 70; 
          if (maxSteps <= 0) return 1;
          const requiredStep = range / maxSteps;
          const exponent = Math.floor(Math.log10(requiredStep));
          const magnitude = Math.pow(10, exponent);
          const r = requiredStep / magnitude;
          let niceFraction;
          if (r <= 1.5) niceFraction = 1;
          else if (r <= 3) niceFraction = 2;
          else if (r <= 7) niceFraction = 5;
          else niceFraction = 10;
          return niceFraction * magnitude;
      };
      
      const stepX = getNiceStep(rangeX, width);
      const stepY = getNiceStep(rangeY, height);
      
      ctx.beginPath();
      for (let x = minX - (minX % stepX); x <= maxX; x += stepX) {
        const canvasX = mapX(x);
        ctx.moveTo(canvasX, 0);
        ctx.lineTo(canvasX, height);
      }
      for (let y = minY - (minY % stepY); y <= maxY; y += stepY) {
        const canvasY = mapY(y);
        ctx.moveTo(0, canvasY);
        ctx.lineTo(width, canvasY);
      }
      ctx.stroke();

      ctx.strokeStyle = '#676e7c'; // Axes color
      ctx.lineWidth = 1;
      const originX = mapX(0);
      const originY = mapY(0);
      ctx.beginPath();
      ctx.moveTo(0, originY);
      ctx.lineTo(width, originY);
      ctx.moveTo(originX, 0);
      ctx.lineTo(originX, height);
      ctx.stroke();

      const formatNumber = (n: number) => n.toFixed(2).replace(/\.0+$/, '');
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let y = minY - (minY % stepY); y <= maxY; y += stepY) {
           if (Math.abs(y) < 1e-9) continue;
           ctx.fillText(formatNumber(y), originX - 5, mapY(y));
       }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
       for (let x = minX - (minX % stepX); x <= maxX; x += stepX) {
           if (Math.abs(x) < 1e-9) continue;
           ctx.fillText(formatNumber(x), mapX(x), originY + 5);
       }
      ctx.fillText('0', originX - 10, originY + 5);


      const drawLine = (eq: EquationCoefficients, color: string) => {
        if (!eq) return;
        const { a, b, c } = eq;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();

        if (Math.abs(b) > 1e-9) {
          const y1 = (c - a * minX) / b;
          const y2 = (c - a * maxX) / b;
          ctx.moveTo(mapX(minX), mapY(y1));
          ctx.lineTo(mapX(maxX), mapY(y2));
        } else {
          if (Math.abs(a) < 1e-9) return;
          const x = c / a;
          ctx.moveTo(mapX(x), 0);
          ctx.lineTo(mapX(x), height);
        }
        ctx.stroke();

        // Draw label
        ctx.fillStyle = color;
        ctx.font = `bold 14px 'Inter'`;
        
        let labelX, labelY;
        if (Math.abs(b) > 1e-9) { // Not a vertical line
            labelX = maxX * 0.9;
            labelY = (c - a * labelX) / b;
        } else { // Vertical line
            labelX = c / a;
            labelY = maxY * 0.9;
        }
        
        const canvasLabelX = mapX(labelX);
        const canvasLabelY = mapY(labelY);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        // Add a semi-transparent background for readability
        const textMetrics = ctx.measureText(eq.original);
        ctx.fillStyle = 'rgba(40, 44, 52, 0.7)';
        ctx.fillRect(canvasLabelX - textMetrics.width / 2 - 4, canvasLabelY - 18, textMetrics.width + 8, 20);
        ctx.fillStyle = color;
        ctx.fillText(eq.original, canvasLabelX, canvasLabelY - 2);
      };

      if (eq1) drawLine(eq1, '#61afef'); // Blue
      if (eq2) drawLine(eq2, '#c678dd'); // Purple

      if (solution?.type === 'unique' && solution.x !== undefined && solution.y !== undefined) {
        const solX = solution.x;
        const solY = solution.y;
        const canvasSolX = mapX(solX);
        const canvasSolY = mapY(solY);

        ctx.fillStyle = '#98c379'; // Green
        ctx.strokeStyle = '#282c34';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(canvasSolX, canvasSolY, 6, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();

        // Draw solution label
        const labelText = `(${formatNumber(solX)}, ${formatNumber(solY)})`;
        ctx.font = `bold 14px 'Inter'`;
        ctx.fillStyle = '#98c379';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        // Add background for label
        const textMetrics = ctx.measureText(labelText);
        ctx.fillStyle = 'rgba(40, 44, 52, 0.8)';
        ctx.fillRect(canvasSolX - textMetrics.width / 2 - 4, canvasSolY - 30, textMetrics.width + 8, 20);
        ctx.fillStyle = '#98c379'; // Reset for text
        ctx.fillText(labelText, canvasSolX, canvasSolY - 12);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
        if (animationFrameId.current) {
            cancelAnimationFrame(animationFrameId.current);
        }
        animationFrameId.current = requestAnimationFrame(drawGraph);
    });
    
    resizeObserver.observe(container);
    
    // Initial draw
    requestAnimationFrame(drawGraph);

    return () => {
      resizeObserver.disconnect();
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [eq1, eq2, solution]);
  
  return (
    <div ref={containerRef} className="w-full h-full bg-[#282c34]">
      <canvas ref={canvasRef}></canvas>
    </div>
  );
};

export default GraphCanvas;

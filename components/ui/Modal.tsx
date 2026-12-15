import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}

// Global stack to track open modals and handle Esc in correct order
const modalStack: string[] = [];

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, maxWidth = 'max-w-2xl' }) => {
  const modalId = React.useId();

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Only close if this is the topmost modal in the stack
        if (modalStack[modalStack.length - 1] === modalId) {
          onClose();
        }
      }
    };

    if (isOpen) {
      modalStack.push(modalId);
      window.addEventListener('keydown', handleEsc);
    }

    return () => {
      if (isOpen) {
        const index = modalStack.indexOf(modalId);
        if (index > -1) {
          modalStack.splice(index, 1);
        }
      }
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose, modalId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-4">
      <div className={`bg-white rounded-lg shadow-xl w-full ${maxWidth} max-h-[90vh] overflow-y-auto transform transition-all`}>
        <div className="flex justify-between items-center gap-3 p-4 border-b border-gray-100">
          <h3 className="text-base sm:text-lg font-bold text-gray-800 leading-tight break-words min-w-0">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-red-500 transition-colors shrink-0">
            <X size={22} />
          </button>
        </div>
        <div className="p-4 sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
};
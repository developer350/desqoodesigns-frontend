import { useEffect } from 'react';
import { Modal } from '../../components/ui/Modal';
import { useAuthStore } from '../../store/useAuthStore';
import { AuthPage } from './AuthPage';

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  notice?: string | null;
}

export function AuthModal({ open, onClose, notice }: AuthModalProps) {
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (open && user) {
      onClose();
    }
  }, [open, user, onClose]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sign in to Desqoo CAD Studio"
      description="Optional cloud account for saving and syncing STEP projects."
      maxWidthClass="max-w-md"
    >
      <AuthPage embedded notice={notice} />
    </Modal>
  );
}

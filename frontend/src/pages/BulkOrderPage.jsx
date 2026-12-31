import React from 'react';
import { useNavigate } from 'react-router-dom';
import BulkOrderModal from '../components/BulkOrderModal';

export default function BulkOrderPage() {
  const navigate = useNavigate();
  return <BulkOrderModal isOpen={true} asPage={true} onClose={() => navigate('/menu')} />;
}

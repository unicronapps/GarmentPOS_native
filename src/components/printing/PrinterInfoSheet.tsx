import React, { useCallback, useEffect, useState } from 'react';
import { Button, Divider } from 'react-native-paper';
import { readPrinterProperties } from '../../services/printService';
import { PrinterProperties, SavedPrinter } from '../../types/printer';
import { AppModal, InfoRow, Notice, StateView } from '../ui';

const NOT_REPORTED = 'Not reported';

interface PrinterInfoSheetProps {
  printer: SavedPrinter;
  onClose: () => void;
}

/** Connects to the printer and shows what it says about itself. */
export function PrinterInfoSheet({ printer, onClose }: PrinterInfoSheetProps) {
  const [properties, setProperties] = useState<PrinterProperties | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setProperties(null);
    setError(null);
    try {
      setProperties(await readPrinterProperties(printer));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The printer did not answer.',
      );
    }
  }, [printer]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppModal
      visible
      variant="sheet"
      title={printer.name}
      testID="printer-info-sheet"
      closeTestID="printer-info-close"
      scrollable
      onClose={onClose}
      footer={
        <Button
          testID="printer-info-refresh"
          icon="refresh"
          disabled={!properties && !error}
          onPress={load}
        >
          Check again
        </Button>
      }
    >
      {error ? (
        <Notice tone="danger" textTestID="printer-info-error">
          {error}
        </Notice>
      ) : properties ? (
        <>
          <Notice
            tone={
              properties.status === null
                ? 'primary'
                : properties.statusOk
                ? 'success'
                : 'warning'
            }
            textTestID="printer-info-status"
          >
            {properties.status ??
              'Connected. This model does not report its status.'}
          </Notice>
          <InfoRow label="Paper" valueTestID="printer-info-paper">
            {properties.paper ?? NOT_REPORTED}
          </InfoRow>
          <InfoRow label="Maker">{properties.maker ?? NOT_REPORTED}</InfoRow>
          <InfoRow label="Model" valueTestID="printer-info-model">
            {properties.model ?? NOT_REPORTED}
          </InfoRow>
          <InfoRow label="Firmware">
            {properties.firmware ?? NOT_REPORTED}
          </InfoRow>
          <InfoRow label="Serial number">
            {properties.serial ?? NOT_REPORTED}
          </InfoRow>
        </>
      ) : (
        <StateView loading message="Asking the printer..." />
      )}
      <Divider />
      <InfoRow label="Bluetooth address">{printer.address}</InfoRow>
      <InfoRow label="Type">
        {printer.language === 'escpos'
          ? 'Receipt (ESC/POS)'
          : 'Label stickers (TSPL)'}
      </InfoRow>
      <InfoRow label="Size">
        {printer.language === 'escpos'
          ? `${printer.paperWidth} mm roll`
          : `${printer.labelSize.widthMm} x ${printer.labelSize.heightMm} mm`}
      </InfoRow>
    </AppModal>
  );
}

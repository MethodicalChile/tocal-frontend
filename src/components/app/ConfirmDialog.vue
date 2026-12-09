<script setup>
// Diálogo de confirmación (lib/confirm.js). Escape o clic fuera equivale a cancelar.
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { confirmState, responder } from '@/lib/confirm';

function onOpen(v) {
  if (!v) responder(false);
}
</script>

<template>
  <Dialog :open="confirmState.open" @update:open="onOpen">
    <DialogContent class="sm:max-w-md" data-testid="confirmar">
      <DialogHeader>
        <DialogTitle>{{ confirmState.titulo }}</DialogTitle>
        <DialogDescription v-if="confirmState.descripcion">{{ confirmState.descripcion }}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="ghost" @click="responder(false)">Cancelar</Button>
        <Button :variant="confirmState.peligro ? 'destructive' : 'default'" @click="responder(true)">{{ confirmState.accion }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

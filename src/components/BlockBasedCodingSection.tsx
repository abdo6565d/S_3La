import React, { useState, useEffect, useMemo } from 'react';
import { 
  Code, Copy, Check, Download, AlertTriangle, Plus, 
  Layers, Terminal, FileCode, SplitSquareVertical, GripVertical,
  RefreshCw, CheckCircle2, Move, Edit3, ArrowRight, RotateCcw,
  Sparkles, Sliders, CheckSquare, Flame, Zap, Cpu
} from 'lucide-react';
import { cn } from '../lib/utils';
import { 
  CodeBlock, 
  BlockCategory, 
  CodingViewMode, 
  BlockValidationWarning 
} from '../types/blockCoding';
import { 
  validateBlockTree, 
  compileBlocksToCpp, 
  generateDefaultBlocks 
} from '../lib/blockCompiler';
import BlockWorkspace, { DragPayload } from './BlockWorkspace';

interface BlockBasedCodingSectionProps {
  selectedComponentIds: string[];
  ledColors?: string[];
  initialCode?: string;
  onCodeChange?: (newCode: string) => void;
  onBurnCode?: (code: string) => void;
  lastBurnedTime?: string | null;
}

// Helper to guarantee 100% unique IDs across the entire block tree
function ensureUniqueBlockIds(list: CodeBlock[], seen = new Set<string>()): CodeBlock[] {
  return list.map(b => {
    let newId = b.id;
    if (!newId || seen.has(newId)) {
      newId = `blk-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    }
    seen.add(newId);

    return {
      ...b,
      id: newId,
      children: b.children ? ensureUniqueBlockIds(b.children, seen) : undefined,
      elseChildren: b.elseChildren ? ensureUniqueBlockIds(b.elseChildren, seen) : undefined,
    };
  });
}

export default function BlockBasedCodingSection({
  selectedComponentIds,
  ledColors = ['Red', 'Green', 'Blue'],
  initialCode,
  onCodeChange,
  onBurnCode,
  lastBurnedTime
}: BlockBasedCodingSectionProps) {
  // Mode toggle: 'blocks' (Block-based) | 'text' (Text-based) | 'both' (Split view)
  const [viewMode, setViewMode] = useState<CodingViewMode>('both');
  
  // Active palette category filter
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<BlockCategory | 'all'>('all');

  // Burning / Flashing state for Hardware Simulation
  const [isBurning, setIsBurning] = useState<boolean>(false);
  const [burnPhase, setBurnPhase] = useState<'idle' | 'compiling' | 'burning' | 'verifying' | 'success'>('idle');

  // Blocks tree state
  const [blocks, setBlocks] = useState<CodeBlock[]>(() => 
    ensureUniqueBlockIds(generateDefaultBlocks(selectedComponentIds, ledColors))
  );

  // Selected block ID on the canvas for synchronization
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  // Editable text code state for Text-based mode
  const [editableCode, setEditableCode] = useState<string>('');
  const [isTextDirty, setIsTextDirty] = useState<boolean>(false);

  // Copy code feedback
  const [copied, setCopied] = useState<boolean>(false);

  // Drag and drop state
  const [draggedItem, setDraggedItem] = useState<DragPayload | null>(null);
  const [activeDropZone, setActiveDropZone] = useState<string | null>(null);

  // Notification message
  const [notification, setNotification] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleBurnToSimulator = async () => {
    if (isBurning) return;
    setIsBurning(true);
    setBurnPhase('compiling');

    const codeToBurn = isTextDirty ? editableCode : compiledCode;

    // Step 1: Compiling
    await new Promise(r => setTimeout(r, 260));
    setBurnPhase('burning');

    // Step 2: Flashing Flash ROM
    await new Promise(r => setTimeout(r, 380));
    setBurnPhase('verifying');

    // Step 3: Verifying flash
    await new Promise(r => setTimeout(r, 220));
    setBurnPhase('success');

    if (onBurnCode) {
      onBurnCode(codeToBurn);
    }

    showNotification('🔥 Sketch burned to ATmega328P! Hardware simulation is actively executing code.');

    setTimeout(() => {
      setIsBurning(false);
      setBurnPhase('idle');
    }, 1200);
  };

  // Sync default blocks on component selection change if canvas is empty
  useEffect(() => {
    if (blocks.length === 0) {
      const def = generateDefaultBlocks(selectedComponentIds, ledColors);
      setBlocks(def);
    }
  }, [selectedComponentIds]);

  // Validation
  const validationWarnings = useMemo<BlockValidationWarning[]>(() => {
    return validateBlockTree(blocks);
  }, [blocks]);

  // C++ compilation from current visual blocks
  const compiledCode = useMemo<string>(() => {
    return compileBlocksToCpp(blocks);
  }, [blocks]);

  // Sync compiled code to editableCode when blocks change and text wasn't manually edited
  useEffect(() => {
    if (!isTextDirty) {
      setEditableCode(compiledCode);
    }
  }, [compiledCode, isTextDirty]);

  // Upward sync to parent
  useEffect(() => {
    if (onCodeChange && compiledCode) {
      onCodeChange(isTextDirty ? editableCode : compiledCode);
    }
  }, [compiledCode, editableCode, isTextDirty, onCodeChange]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(isTextDirty ? editableCode : compiledCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showNotification('Arduino C++ code copied to clipboard!');
    } catch (e) {
      console.error('Failed to copy', e);
    }
  };

  const handleDownloadIno = () => {
    const codeToDownload = isTextDirty ? editableCode : compiledCode;
    const blob = new Blob([codeToDownload], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arduino_sketch.ino';
    link.click();
    URL.revokeObjectURL(url);
    showNotification('Downloaded arduino_sketch.ino!');
  };

  const handleResetToCircuit = () => {
    const fresh = generateDefaultBlocks(selectedComponentIds, ledColors);
    setBlocks(fresh);
    setIsTextDirty(false);
    setSelectedBlockId(null);
    showNotification('Restored default circuit blocks!');
  };

  const handleResyncFromBlocks = () => {
    setEditableCode(compiledCode);
    setIsTextDirty(false);
    showNotification('Code re-synchronized from visual blocks!');
  };

  // Auto-fix a validation warning
  const handleAutoFix = (warning: BlockValidationWarning) => {
    if (warning.suggestedValue === undefined) return;

    if (warning.suggestedValue === 'move_to_loop') {
      setBlocks(prev => {
        const blk = prev.find(b => b.id === warning.blockId);
        if (!blk) return prev;
        const remaining = prev.filter(b => b.id !== warning.blockId);
        return remaining.map(root => {
          if (root.type === 'event_loop') {
            return {
              ...root,
              children: [...(root.children || []), blk]
            };
          }
          return root;
        });
      });
      showNotification('Moved unreachable block into loop cycle!');
      return;
    }

    function fixInList(list: CodeBlock[]): CodeBlock[] {
      return list.map(b => {
        if (b.id === warning.blockId) {
          if (warning.field === 'isConstant') {
            return {
              ...b,
              params: {
                ...b.params,
                isConstant: false,
                mode: 'dynamic'
              }
            };
          }
          return {
            ...b,
            params: {
              ...b.params,
              [warning.field]: warning.suggestedValue
            }
          };
        }
        return {
          ...b,
          children: b.children ? fixInList(b.children) : undefined,
          elseChildren: b.elseChildren ? fixInList(b.elseChildren) : undefined
        };
      });
    }

    setBlocks(prev => fixInList(prev));
    showNotification(`Auto-fixed: ${warning.actionText || 'Applied correction'}!`);
  };

  // Update a block parameter
  const handleUpdateBlockParam = (blockId: string, paramKey: string, val: any) => {
    function updateInList(list: CodeBlock[]): CodeBlock[] {
      return list.map(b => {
        if (b.id === blockId) {
          return {
            ...b,
            params: {
              ...b.params,
              [paramKey]: val
            }
          };
        }
        return {
          ...b,
          children: b.children ? updateInList(b.children) : undefined,
          elseChildren: b.elseChildren ? updateInList(b.elseChildren) : undefined
        };
      });
    }

    setBlocks(prev => updateInList(prev));
  };

  // Delete a block
  const handleDeleteBlock = (blockId: string) => {
    function deleteFromList(list: CodeBlock[]): CodeBlock[] {
      return list
        .filter(b => b.id !== blockId)
        .map(b => ({
          ...b,
          children: b.children ? deleteFromList(b.children) : undefined,
          elseChildren: b.elseChildren ? deleteFromList(b.elseChildren) : undefined
        }));
    }

    setBlocks(prev => deleteFromList(prev));
    if (selectedBlockId === blockId) setSelectedBlockId(null);
    showNotification('Block removed');
  };

  // Duplicate a block safely and immutably
  const handleDuplicateBlock = (targetBlock: CodeBlock) => {
    let inserted = false;

    const cloneBlock = (b: CodeBlock): CodeBlock => ({
      ...b,
      id: `dup-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      params: { ...b.params },
      children: b.children?.map(cloneBlock),
      elseChildren: b.elseChildren?.map(cloneBlock)
    });

    function insertAfterInList(list: CodeBlock[]): CodeBlock[] {
      const result: CodeBlock[] = [];
      for (const item of list) {
        const clonedItem: CodeBlock = {
          ...item,
          children: item.children ? insertAfterInList(item.children) : undefined,
          elseChildren: item.elseChildren ? insertAfterInList(item.elseChildren) : undefined
        };
        result.push(clonedItem);

        if (item.id === targetBlock.id && !inserted) {
          result.push(cloneBlock(targetBlock));
          inserted = true;
        }
      }
      return result;
    }

    setBlocks(prev => {
      inserted = false;
      const updated = insertAfterInList(prev);
      return ensureUniqueBlockIds(updated);
    });
    showNotification('Block duplicated!');
  };

  // Instantiate template block
  const instantiateTemplate = (template: Partial<CodeBlock>): CodeBlock => {
    const makeId = () => `b-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    return {
      id: makeId(),
      type: template.type || 'io_digital_write',
      category: template.category || 'control',
      params: { ...(template.params || {}) },
      comment: template.comment,
      children: template.children?.map(c => ({ ...c, id: makeId() })) || [],
      elseChildren: template.elseChildren?.map(c => ({ ...c, id: makeId() })) || []
    };
  };

  // Remove block helper
  const removeBlock = (tree: CodeBlock[], id: string): { newTree: CodeBlock[]; removed: CodeBlock | null } => {
    let removed: CodeBlock | null = null;

    function prune(list: CodeBlock[]): CodeBlock[] {
      const out: CodeBlock[] = [];
      for (const b of list) {
        if (b.id === id) {
          removed = b;
          continue;
        }
        out.push({
          ...b,
          children: b.children ? prune(b.children) : undefined,
          elseChildren: b.elseChildren ? prune(b.elseChildren) : undefined
        });
      }
      return out;
    }

    return { newTree: prune(tree), removed };
  };

  // Handle drop on target
  const handleDropOnTarget = (
    targetType: 'inside_children' | 'inside_else' | 'before_block' | 'after_block' | 'condition_integrate',
    targetId: string,
    payload: DragPayload
  ) => {
    let blockToPlace: CodeBlock | null = null;
    let baseTree = blocks;

    if (payload.source === 'palette' && payload.template) {
      blockToPlace = instantiateTemplate(payload.template);
    } else if (payload.source === 'canvas' && payload.blockId) {
      if (payload.blockId === targetId) {
        setDraggedItem(null);
        setActiveDropZone(null);
        return;
      }
      const res = removeBlock(blocks, payload.blockId);
      baseTree = res.newTree;
      blockToPlace = res.removed;
    }

    if (!blockToPlace) {
      setDraggedItem(null);
      setActiveDropZone(null);
      return;
    }

    // Condition Integration (Single or Compound with AND / OR)
    if (targetType === 'condition_integrate') {
      function updateCondition(list: CodeBlock[]): CodeBlock[] {
        return list.map(b => {
          if (b.id === targetId) {
            // Dropping a logic operator block (AND, OR, NOT)
            if (blockToPlace!.type === 'op_logic') {
              const op = blockToPlace!.params.op || '&&';
              if (op === '!') {
                return {
                  ...b,
                  params: {
                    ...b.params,
                    invertCondition: !b.params.invertCondition
                  }
                };
              } else {
                return {
                  ...b,
                  params: {
                    ...b.params,
                    logicOp: op === '||' ? 'OR' : 'AND',
                    sensorType: b.params.sensorType || 'ultrasonic',
                    operator: b.params.operator || '<',
                    threshold: b.params.threshold ?? 20,
                    sensorType2: b.params.sensorType2 || 'ldr',
                    operator2: b.params.operator2 || '<',
                    threshold2: b.params.threshold2 ?? 400
                  }
                };
              }
            }

            // Dropping a sensor block into the condition
            if (blockToPlace!.category === 'sensors') {
              const isSecond = Boolean(b.params.sensorType && (b.params.logicOp === 'AND' || b.params.logicOp === 'OR'));
              const autoJoin = Boolean(b.params.sensorType && b.params.logicOp !== 'AND' && b.params.logicOp !== 'OR');

              let newSensor = 'ultrasonic';
              let newOp = '<';
              let newThresh: any = 20;

              if (blockToPlace!.type === 'sensor_ultrasonic') {
                newSensor = 'ultrasonic'; newOp = '<'; newThresh = 20;
              } else if (blockToPlace!.type === 'sensor_temp_ds18b20') {
                newSensor = 'temp_ds18b20'; newOp = '>'; newThresh = 30;
              } else if (blockToPlace!.type === 'sensor_ldr') {
                newSensor = 'ldr'; newOp = '<'; newThresh = 400;
              } else if (blockToPlace!.type === 'sensor_gas_mq2') {
                newSensor = 'gas_mq2'; newOp = '>'; newThresh = 350;
              } else if (blockToPlace!.type === 'sensor_button') {
                newSensor = 'button'; newOp = '=='; newThresh = 'LOW';
              } else if (blockToPlace!.type === 'sensor_pir') {
                newSensor = 'pir'; newOp = '=='; newThresh = 'HIGH';
              } else if (blockToPlace!.type === 'sensor_soil_moisture') {
                newSensor = 'soil_moisture'; newOp = '<'; newThresh = 400;
              } else if (blockToPlace!.type === 'sensor_water_level') {
                newSensor = 'water_level'; newOp = '<'; newThresh = 300;
              }

              if (isSecond || autoJoin) {
                return {
                  ...b,
                  params: {
                    ...b.params,
                    logicOp: b.params.logicOp && b.params.logicOp !== 'none' ? b.params.logicOp : 'AND',
                    sensorType2: newSensor,
                    operator2: newOp,
                    threshold2: newThresh,
                    pin2: blockToPlace!.params.pin || 'A0'
                  }
                };
              } else {
                return {
                  ...b,
                  params: {
                    ...b.params,
                    sensorType: newSensor,
                    operator: newOp,
                    threshold: newThresh,
                    pin: blockToPlace!.params.pin || '2',
                    trigPin: blockToPlace!.params.trigPin || '9',
                    echoPin: blockToPlace!.params.echoPin || '10'
                  }
                };
              }
            } else if (blockToPlace!.type === 'op_compare') {
              if (b.params.logicOp === 'AND' || b.params.logicOp === 'OR') {
                return {
                  ...b,
                  params: {
                    ...b.params,
                    operator2: blockToPlace!.params.op || '<',
                    threshold2: blockToPlace!.params.right ?? 20
                  }
                };
              } else {
                return {
                  ...b,
                  params: {
                    ...b.params,
                    operator: blockToPlace!.params.op || '<',
                    threshold: blockToPlace!.params.right ?? 20
                  }
                };
              }
            }
          }
          return {
            ...b,
            children: b.children ? updateCondition(b.children) : undefined,
            elseChildren: b.elseChildren ? updateCondition(b.elseChildren) : undefined
          };
        });
      }

      setBlocks(updateCondition(baseTree));
      showNotification('Integrated condition & operator into block!');
      setDraggedItem(null);
      setActiveDropZone(null);
      return;
    }

    // Standard position insertion
    function insertInTree(list: CodeBlock[]): CodeBlock[] {
      const out: CodeBlock[] = [];

      for (const b of list) {
        if (targetType === 'before_block' && b.id === targetId) {
          out.push(blockToPlace!);
        }

        if (b.id === targetId && targetType === 'inside_children') {
          out.push({
            ...b,
            children: [...(b.children || []), blockToPlace!]
          });
          continue;
        }

        if (b.id === targetId && targetType === 'inside_else') {
          out.push({
            ...b,
            elseChildren: [...(b.elseChildren || []), blockToPlace!]
          });
          continue;
        }

        const updatedBlock: CodeBlock = {
          ...b,
          children: b.children ? insertInTree(b.children) : undefined,
          elseChildren: b.elseChildren ? insertInTree(b.elseChildren) : undefined
        };

        out.push(updatedBlock);

        if (targetType === 'after_block' && b.id === targetId) {
          out.push(blockToPlace!);
        }
      }

      return out;
    }

    setBlocks(insertInTree(baseTree));
    showNotification('Block placed & integrated successfully!');
    setDraggedItem(null);
    setActiveDropZone(null);
  };

  // Quick 1-click integrate helper
  const handleQuickIntegrate = (template: Partial<CodeBlock>) => {
    const newBlock = instantiateTemplate(template);

    setBlocks(prev => {
      return prev.map(root => {
        if (root.type === 'event_loop') {
          return {
            ...root,
            children: [...(root.children || []), newBlock]
          };
        }
        return root;
      });
    });

    showNotification('Added block to loop!');
  };

  // Find the selected block object
  const findBlockById = (tree: CodeBlock[], id: string): CodeBlock | null => {
    for (const b of tree) {
      if (b.id === id) return b;
      if (b.children) {
        const found = findBlockById(b.children, id);
        if (found) return found;
      }
      if (b.elseChildren) {
        const found = findBlockById(b.elseChildren, id);
        if (found) return found;
      }
    }
    return null;
  };

  const selectedBlock = useMemo(() => {
    if (!selectedBlockId) return null;
    return findBlockById(blocks, selectedBlockId);
  }, [blocks, selectedBlockId]);

  // Compute keywords for code synchronization highlighting
  const syncKeyword = useMemo<string | null>(() => {
    if (!selectedBlock) return null;
    switch (selectedBlock.type) {
      case 'actuator_servo_angle': return 'myServo.write';
      case 'sensor_ultrasonic': return 'readUltrasonicDistance';
      case 'sensor_temp_ds18b20': return 'sensors.getTempCByIndex';
      case 'actuator_buzzer_tone': return 'tone(';
      case 'actuator_buzzer_stop': return 'noTone(';
      case 'io_digital_write':
      case 'actuator_led':
      case 'actuator_relay': return `digitalWrite(${selectedBlock.params.pin || ''}`;
      case 'io_analog_write': return `analogWrite(${selectedBlock.params.pin || ''}`;
      case 'control_wait': return `delay(${selectedBlock.params.ms || ''}`;
      case 'control_if_else':
      case 'control_if': return 'if (';
      case 'serial_print': return 'Serial.print';
      default: return null;
    }
  }, [selectedBlock]);

  // CATEGORIES DEFINITION (Control, Events, Operators, Sensors, Actuators, Variables, Pins)
  const CATEGORY_SECTIONS = [
    {
      id: 'control' as BlockCategory,
      title: 'Control',
      desc: 'Branches, loops & delays',
      badgeColor: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      borderColor: 'border-amber-500/30'
    },
    {
      id: 'events' as BlockCategory,
      title: 'Events',
      desc: 'Arduino boot & main loop cycle',
      badgeColor: 'text-yellow-400',
      bgColor: 'bg-yellow-500/10',
      borderColor: 'border-yellow-500/30'
    },
    {
      id: 'operators' as BlockCategory,
      title: 'Operators',
      desc: 'Comparisons & value mapping',
      badgeColor: 'text-purple-400',
      bgColor: 'bg-purple-500/10',
      borderColor: 'border-purple-500/30'
    },
    {
      id: 'sensors' as BlockCategory,
      title: 'Sensors',
      desc: 'Ultrasonic, temperature & pin reads',
      badgeColor: 'text-cyan-400',
      bgColor: 'bg-cyan-500/10',
      borderColor: 'border-cyan-500/30'
    },
    {
      id: 'actuators' as BlockCategory,
      title: 'Actuators',
      desc: 'Servo motor, LEDs, tones & relays',
      badgeColor: 'text-emerald-400',
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/30'
    },
    {
      id: 'variables' as BlockCategory,
      title: 'Variables',
      desc: 'Constants, dynamic values & telemetry',
      badgeColor: 'text-rose-400',
      bgColor: 'bg-rose-500/10',
      borderColor: 'border-rose-500/30'
    },
    {
      id: 'pins' as BlockCategory,
      title: 'Pins & IO',
      desc: 'Digital & analog read/write pin modes',
      badgeColor: 'text-sky-400',
      bgColor: 'bg-sky-500/10',
      borderColor: 'border-sky-500/30'
    }
  ];

  // Palette block items grouped by category supporting ALL custom builder components
  const PALETTE_DATA: Record<BlockCategory, { title: string; subtitle: string; template: Partial<CodeBlock> }[]> = {
    control: [
      {
        title: 'if (Condition) then ... else',
        subtitle: 'Branch with both THEN and ELSE execution paths',
        template: {
          type: 'control_if_else',
          category: 'control',
          params: { sensorType: 'ultrasonic', trigPin: '9', echoPin: '10', operator: '<', threshold: 20, unit: 'cm' },
          children: [
            { id: 'sub-1', type: 'actuator_servo_angle', category: 'actuators', params: { pin: '6', angle: 90 } }
          ],
          elseChildren: [
            { id: 'sub-2', type: 'actuator_servo_angle', category: 'actuators', params: { pin: '6', angle: 0 } }
          ]
        }
      },
      {
        title: 'if (Condition) then',
        subtitle: 'Execute nested blocks only when true',
        template: {
          type: 'control_if',
          category: 'control',
          params: { customCondition: 'digitalRead(2) == LOW' },
          children: []
        }
      },
      {
        title: 'repeat [5] times',
        subtitle: 'Run child actions in a fixed count for-loop',
        template: {
          type: 'control_repeat',
          category: 'control',
          params: { count: 5 },
          children: []
        }
      },
      {
        title: 'wait [500] ms (delay)',
        subtitle: 'Pause execution for specified milliseconds',
        template: {
          type: 'control_wait',
          category: 'control',
          params: { ms: 500 }
        }
      }
    ],
    events: [
      {
        title: 'when Arduino starts (setup)',
        subtitle: 'Runs once at startup',
        template: {
          type: 'event_setup',
          category: 'events',
          params: {},
          children: []
        }
      },
      {
        title: 'forever in loop (main cycle)',
        subtitle: 'Repeats endlessly in the void loop()',
        template: {
          type: 'event_loop',
          category: 'events',
          params: {},
          children: []
        }
      }
    ],
    operators: [
      {
        title: '[condition A] [AND (&&) / OR (||)] [condition B]',
        subtitle: 'Combine conditions using boolean AND or OR',
        template: {
          type: 'op_logic',
          category: 'operators',
          params: { op: '&&', leftCond: 'distance < 20', rightCond: 'analogRead(A0) < 400' }
        }
      },
      {
        title: 'NOT (!) [condition]',
        subtitle: 'Invert condition logic (!)',
        template: {
          type: 'op_logic',
          category: 'operators',
          params: { op: '!', cond: 'digitalRead(2) == HIGH' }
        }
      },
      {
        title: '[value] [<, <=, >, ==] [threshold]',
        subtitle: 'Evaluate condition threshold comparison',
        template: {
          type: 'op_compare',
          category: 'operators',
          params: { left: 'distance', op: '<', right: 20 }
        }
      },
      {
        title: 'map [val] from [0..1023] to [0..255]',
        subtitle: 'Scale 10-bit analog reading to 8-bit PWM',
        template: {
          type: 'op_map',
          category: 'operators',
          params: { fromMin: 0, fromMax: 1023, toMin: 0, toMax: 255 }
        }
      }
    ],
    sensors: [
      {
        title: 'read ultrasonic distance (cm)',
        subtitle: 'HC-SR04 sonar reflection range in centimeters',
        template: {
          type: 'sensor_ultrasonic',
          category: 'sensors',
          params: { trigPin: '9', echoPin: '10' }
        }
      },
      {
        title: 'read DS18B20 temperature (°C)',
        subtitle: 'Dallas 1-Wire waterproof digital probe',
        template: {
          type: 'sensor_temp_ds18b20',
          category: 'sensors',
          params: { pin: '2' }
        }
      },
      {
        title: 'read DHT11 temp & humidity',
        subtitle: 'Digital temperature (°C) & humidity (%RH)',
        template: {
          type: 'sensor_dht11',
          category: 'sensors',
          params: { pin: '2', readType: 'temperature' }
        }
      },
      {
        title: 'read LDR ambient light level',
        subtitle: 'Photoresistor analog lux reading',
        template: {
          type: 'sensor_ldr',
          category: 'sensors',
          params: { pin: 'A0' }
        }
      },
      {
        title: 'read push button (pressed)',
        subtitle: 'Tactile momentary push button state',
        template: {
          type: 'sensor_button',
          category: 'sensors',
          params: { pin: '2', activeState: 'LOW' }
        }
      },
      {
        title: 'read PIR motion detector',
        subtitle: 'Passive infrared body motion detection',
        template: {
          type: 'sensor_pir',
          category: 'sensors',
          params: { pin: '2' }
        }
      },
      {
        title: 'read IR obstacle proximity',
        subtitle: 'Infrared reflective proximity switch',
        template: {
          type: 'sensor_ir',
          category: 'sensors',
          params: { pin: '2' }
        }
      },
      {
        title: 'read water level depth',
        subtitle: 'Submerged depth analog detection',
        template: {
          type: 'sensor_water_level',
          category: 'sensors',
          params: { pin: 'A0' }
        }
      },
      {
        title: 'read soil moisture level',
        subtitle: 'Soil volumetric water content probe',
        template: {
          type: 'sensor_soil_moisture',
          category: 'sensors',
          params: { pin: 'A0' }
        }
      },
      {
        title: 'read MQ-2 gas & smoke ppm',
        subtitle: 'Analog smoke, LPG, and CO detection',
        template: {
          type: 'sensor_gas_mq2',
          category: 'sensors',
          params: { pin: 'A0' }
        }
      },
      {
        title: 'read TCS3200 RGB color',
        subtitle: 'Color frequency sensor (Red, Green, Blue)',
        template: {
          type: 'sensor_color_tcs3200',
          category: 'sensors',
          params: { outPin: '4', channel: 'red' }
        }
      },
      {
        title: 'read MPU6050 6-axis gyro/accel',
        subtitle: 'I2C motion & orientation gyroscope',
        template: {
          type: 'sensor_mpu6050',
          category: 'sensors',
          params: { axis: 'pitch' }
        }
      },
      {
        title: 'read 2-axis joystick',
        subtitle: 'Analog thumb stick (VRx, VRy, Button)',
        template: {
          type: 'sensor_joystick',
          category: 'sensors',
          params: { axis: 'X' }
        }
      },
      {
        title: 'read 4x4 matrix keypad',
        subtitle: '16-key matrix keypad scan',
        template: {
          type: 'sensor_keypad',
          category: 'sensors',
          params: {}
        }
      },
      {
        title: 'read rotary encoder knob',
        subtitle: 'Quadrature knob steps & push button',
        template: {
          type: 'sensor_rotary_encoder',
          category: 'sensors',
          params: {}
        }
      },
      {
        title: 'read analog potentiometer',
        subtitle: 'Variable rotary knob voltage (0-1023)',
        template: {
          type: 'sensor_potentiometer',
          category: 'sensors',
          params: { pin: 'A0' }
        }
      },
      {
        title: 'read analog pin [A0-A5] (ADC)',
        subtitle: '10-bit analog voltage conversion (0 - 1023)',
        template: {
          type: 'io_analog_read',
          category: 'sensors',
          params: { pin: 'A0' }
        }
      },
      {
        title: 'read digital pin [D2-D13]',
        subtitle: 'Sample logic state (HIGH / LOW)',
        template: {
          type: 'io_digital_read',
          category: 'sensors',
          params: { pin: '2' }
        }
      }
    ],
    actuators: [
      {
        title: 'rotate servo on pin [pin] to [angle]°',
        subtitle: 'Position SG90 Micro Servo motor (0° to 180°)',
        template: {
          type: 'actuator_servo_angle',
          category: 'actuators',
          params: { pin: '6', angle: 90 },
          comment: 'Rotate servo to target angle'
        }
      },
      {
        title: 'rotate 28BYJ-48 stepper motor',
        subtitle: 'ULN2003 driver precision steps and RPM',
        template: {
          type: 'actuator_stepper_motor',
          category: 'actuators',
          params: { steps: 512, speed: 15, direction: 'CW' }
        }
      },
      {
        title: 'drive DC motor speed & direction',
        subtitle: 'PWM motor speed control (0-255)',
        template: {
          type: 'actuator_dc_motor',
          category: 'actuators',
          params: { pin: '5', speed: 200 }
        }
      },
      {
        title: 'L298N dual motor driver',
        subtitle: 'H-Bridge forward / reverse dual control',
        template: {
          type: 'actuator_motor_driver',
          category: 'actuators',
          params: { direction: 'FORWARD', speed: 200 }
        }
      },
      {
        title: 'display text on I2C LCD 16x2',
        subtitle: 'Write alphanumeric text to 2-wire LCD',
        template: {
          type: 'actuator_lcd_i2c',
          category: 'actuators',
          params: { text: 'Hello Arduino', row: 0, col: 0 }
        }
      },
      {
        title: 'set LED light output [HIGH/LOW]',
        subtitle: 'Indicator LED color output switch',
        template: {
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        }
      },
      {
        title: 'play buzzer tone [1000] Hz',
        subtitle: 'Emit audio frequency on piezo buzzer',
        template: {
          type: 'actuator_buzzer_tone',
          category: 'actuators',
          params: { pin: '8', frequency: 1000, duration: 250 }
        }
      },
      {
        title: 'stop buzzer tone',
        subtitle: 'Silence piezo buzzer pin with noTone()',
        template: {
          type: 'actuator_buzzer_stop',
          category: 'actuators',
          params: { pin: '8' }
        }
      },
      {
        title: 'play speaker audio output',
        subtitle: 'Audible speaker sound frequency',
        template: {
          type: 'actuator_speaker',
          category: 'actuators',
          params: { pin: '8', frequency: 880, duration: 300 }
        }
      },
      {
        title: 'DFPlayer Mini MP3 player',
        subtitle: 'Trigger SD card audio tracks & volume',
        template: {
          type: 'actuator_dfplayer',
          category: 'actuators',
          params: { command: 'play', track: 1, volume: 25 }
        }
      },
      {
        title: 'set relay module [ON/OFF]',
        subtitle: 'Switch mechanical relay coil state',
        template: {
          type: 'actuator_relay',
          category: 'actuators',
          params: { pin: '7', state: 'HIGH' }
        }
      },
      {
        title: 'set red laser diode module',
        subtitle: 'Laser pointer module beam toggle',
        template: {
          type: 'actuator_laser',
          category: 'actuators',
          params: { pin: '4', state: 'HIGH' }
        }
      },
      {
        title: 'trigger vibration motor',
        subtitle: 'Haptic feedback vibration intensity',
        template: {
          type: 'actuator_vibrator',
          category: 'actuators',
          params: { pin: '5', value: 200 }
        }
      },
      {
        title: 'switch water pump submersible',
        subtitle: 'Water pump motor relay output',
        template: {
          type: 'actuator_pump',
          category: 'actuators',
          params: { pin: '7', state: 'HIGH' }
        }
      },
      {
        title: 'HC-05 Bluetooth serial command',
        subtitle: 'Wireless UART Bluetooth telemetry',
        template: {
          type: 'comm_bluetooth_hc05',
          category: 'actuators',
          params: { command: 'A' }
        }
      },
      {
        title: 'set digital pin [pin] to [HIGH/LOW]',
        subtitle: 'Turn digital output pin ON / OFF',
        template: {
          type: 'io_digital_write',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        }
      },
      {
        title: 'set PWM / analog pin [pin] to [0-255]',
        subtitle: 'analogWrite() duty cycle for motor/dimmer',
        template: {
          type: 'io_analog_write',
          category: 'actuators',
          params: { pin: '3', value: 128 }
        }
      }
    ],
    variables: [
      {
        title: 'set dynamic variable [val = 10]',
        subtitle: 'Mutable runtime variable (int)',
        template: {
          type: 'var_set',
          category: 'variables',
          params: { varName: 'sensorVal', mode: 'dynamic', isConstant: false, sourceType: 'constant', value: 10 }
        }
      },
      {
        title: 'set constant variable [const int = 20]',
        subtitle: 'Immutable compile-time constant (const int)',
        template: {
          type: 'var_set',
          category: 'variables',
          params: { varName: 'THRESHOLD', mode: 'const', isConstant: true, sourceType: 'constant', value: 20 }
        }
      },
      {
        title: 'Serial.println("[text]")',
        subtitle: 'Send telemetry or debug message to Serial Monitor',
        template: {
          type: 'serial_print',
          category: 'variables',
          params: { text: 'System Operational!', newline: true }
        }
      }
    ],
    pins: [
      {
        title: 'configure pinMode [pin] as [mode]',
        subtitle: 'Set pin to OUTPUT, INPUT, or INPUT_PULLUP',
        template: {
          type: 'io_pin_mode',
          category: 'pins',
          params: { pin: '13', mode: 'OUTPUT' }
        }
      },
      {
        title: 'digitalWrite([pin], [HIGH/LOW])',
        subtitle: 'Drive logic level to output pin',
        template: {
          type: 'io_digital_write',
          category: 'pins',
          params: { pin: '13', state: 'HIGH' }
        }
      },
      {
        title: 'analogWrite([PWM pin], [0-255])',
        subtitle: 'Output PWM duty cycle to pin D3, D5, D6, D9..',
        template: {
          type: 'io_analog_write',
          category: 'pins',
          params: { pin: '3', value: 128 }
        }
      }
    ]
  };

  const displayedCategories = useMemo(() => {
    if (activeCategoryFilter === 'all') return CATEGORY_SECTIONS;
    return CATEGORY_SECTIONS.filter(c => c.id === activeCategoryFilter);
  }, [activeCategoryFilter]);

  // Render code lines with line numbering and selection sync highlight
  const renderCodeLines = () => {
    const code = isTextDirty ? editableCode : compiledCode;
    const lines = code.split('\n');

    return lines.map((line, idx) => {
      const lineNum = idx + 1;
      const isHighlighted = syncKeyword && line.includes(syncKeyword);

      return (
        <div 
          key={idx}
          className={cn(
            "flex items-start px-2 py-0.5 font-mono text-xs transition-colors",
            isHighlighted 
              ? "bg-cyan-500/20 text-cyan-200 border-l-2 border-cyan-400 font-bold" 
              : "hover:bg-white/5 text-slate-300"
          )}
        >
          <span className="w-8 shrink-0 text-slate-600 select-none text-[10px] text-right pr-2">
            {lineNum}
          </span>
          <span className="break-all whitespace-pre-wrap flex-1">
            {line}
          </span>
          {isHighlighted && (
            <span className="text-[10px] text-cyan-400 font-bold bg-cyan-500/20 px-1 rounded ml-2 shrink-0 select-none">
              SYNCED
            </span>
          )}
        </div>
      );
    });
  };

  return (
    <div className="bg-lab-card border border-lab-border rounded-2xl overflow-hidden space-y-0 shadow-xl">
      {/* Top Header Bar with Mode Toggle: Block-based vs Text-based */}
      <div className="p-4 sm:p-5 border-b border-lab-border bg-gradient-to-r from-lab-card via-[#12161f] to-lab-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <FileCode className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Coding Studio
              </h3>
              <span className="text-xs text-lab-muted">·</span>
              <span className="text-xs text-cyan-400 font-mono">BlockWorkspace & C++ Sync</span>
            </div>
            <p className="text-xs text-lab-muted mt-0.5">
              Build your logic visually with drag-and-drop block canvas or inspect synchronized Arduino C++ code
            </p>
          </div>
        </div>

        {/* Primary View Mode Toggle: [Block-based | Text-based | Split View] */}
        <div className="flex items-center gap-2">
          <div className="p-1 bg-black/60 border border-white/10 rounded-xl flex items-center gap-1 shadow-inner">
            <button
              type="button"
              onClick={() => setViewMode('blocks')}
              className={cn(
                "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5",
                viewMode === 'blocks'
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm font-bold"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Block-based</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('text')}
              className={cn(
                "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5",
                viewMode === 'text'
                  ? "bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-sm font-bold"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <Code className="w-3.5 h-3.5" />
              <span>Text-based</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('both')}
              className={cn(
                "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5",
                viewMode === 'both'
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm font-bold"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <SplitSquareVertical className="w-3.5 h-3.5" />
              <span>Split View</span>
            </button>
          </div>

          {/* 🔥 Burn Code to Hardware Simulator Button */}
          <button aria-label="Compile and Burn/Flash code logic directly into simulated Arduino ATmega328P Flash memory"
            type="button"
            onClick={handleBurnToSimulator}
            disabled={isBurning}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg select-none",
              isBurning
                ? "bg-amber-500 text-black animate-pulse"
                : "bg-gradient-to-r from-orange-600 via-amber-500 to-yellow-500 hover:from-orange-500 hover:to-yellow-400 text-black font-extrabold shadow-orange-500/25 ring-2 ring-orange-400/40 hover:scale-[1.02]"
            )}
            title="Compile and Burn/Flash code logic directly into simulated Arduino ATmega328P Flash memory"
          >
            <Flame className={cn("w-4 h-4", isBurning ? "animate-spin text-black" : "text-black fill-current")} />
            <span>
              {burnPhase === 'compiling' ? 'Compiling sketch...' :
               burnPhase === 'burning' ? 'Burning Flash (ATmega328P)...' :
               burnPhase === 'verifying' ? 'Verifying 100%...' :
               burnPhase === 'success' ? 'Burn Complete! 🚀' :
               'Burn Code to Simulator'}
            </span>
            {lastBurnedTime && !isBurning && (
              <span className="hidden sm:inline text-[10px] bg-black/25 text-black px-1.5 py-0.5 rounded font-mono font-semibold">
                {lastBurnedTime}
              </span>
            )}
          </button>

          <button aria-label="Reset blocks to match active circuit components"
            type="button"
            onClick={handleResetToCircuit}
            className="p-2 text-slate-400 hover:text-white bg-black/40 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-medium transition-colors"
            title="Reset blocks to match active circuit components"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hardware Range Validation Notice Banner */}
      {validationWarnings.length > 0 && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-5 py-3 flex items-center justify-between gap-4 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <strong>{validationWarnings.length} Hardware Range Notice{validationWarnings.length > 1 ? 's' : ''}:</strong>{' '}
              {validationWarnings[0].message}
            </div>
          </div>
          <button
            type="button"
            onClick={() => validationWarnings.forEach(handleAutoFix)}
            className="px-2.5 py-1 bg-amber-500/30 hover:bg-amber-500/50 border border-amber-400/50 rounded-lg text-xs font-bold text-amber-100 transition-colors shrink-0"
          >
            Auto-Fix All
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {notification && (
        <div className="bg-emerald-500/15 border-b border-emerald-500/30 px-5 py-2 flex items-center gap-2 text-xs text-emerald-300 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{notification}</span>
        </div>
      )}

      {/* Synchronization Status Bar */}
      {selectedBlock && (
        <div className="bg-cyan-500/10 border-b border-cyan-500/20 px-5 py-2 flex items-center justify-between text-xs text-cyan-300">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span>
              <strong>Selected Block Synchronized:</strong> {selectedBlock.type} ({selectedBlock.category})
            </span>
          </div>
          <span className="text-[11px] text-cyan-400/80 font-mono">
            {viewMode === 'blocks' ? 'Switch to Text-based or Split view to view matching C++ code' : 'Matching lines highlighted below'}
          </span>
        </div>
      )}

      {/* Main Workspace Body */}
      <div className={cn(
        "grid gap-0",
        viewMode === 'both' ? "grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-lab-border" : "grid-cols-1"
      )}>
        {/* ===================== BLOCK-BASED WORKSPACE COLUMN ===================== */}
        {(viewMode === 'blocks' || viewMode === 'both') && (
          <div className={cn(
            "p-5 space-y-4",
            viewMode === 'both' ? "lg:col-span-7" : "col-span-1"
          )}>
            {/* Category Ribbon / Section Filter */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold uppercase tracking-wider text-[11px] text-slate-300">
                  Block Categories
                </span>
                <span className="text-[11px] text-cyan-400 font-mono flex items-center gap-1">
                  <Move className="w-3 h-3" /> Drag block to canvas
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCategoryFilter('all')}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all",
                    activeCategoryFilter === 'all'
                      ? "bg-white/15 border-white/30 text-white shadow-sm font-bold"
                      : "bg-black/30 border-white/5 text-slate-400 hover:text-white"
                  )}
                >
                  All Sections
                </button>

                {CATEGORY_SECTIONS.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategoryFilter(cat.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5",
                      activeCategoryFilter === cat.id
                        ? cn(cat.bgColor, cat.borderColor, cat.badgeColor, "shadow-sm scale-102 font-bold")
                        : "bg-black/30 border-white/5 text-slate-400 hover:text-white"
                    )}
                  >
                    <span>{cat.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Categorized Palette Sections */}
            <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
              {displayedCategories.map(cat => {
                const items = PALETTE_DATA[cat.id] || [];
                if (items.length === 0) return null;

                return (
                  <div key={cat.id} className="bg-black/40 border border-white/5 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className={cn("text-xs font-extrabold font-mono uppercase px-2 py-0.5 rounded", cat.bgColor, cat.badgeColor)}>
                        {cat.title}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {items.length} blocks
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {items.map((item, idx) => (
                        <div
                          key={idx}
                          draggable={true}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDraggedItem({ source: 'palette', template: item.template });
                            e.dataTransfer.setData('application/json', JSON.stringify({ source: 'palette', template: item.template }));
                            e.dataTransfer.effectAllowed = 'copy';
                          }}
                          onDragEnd={() => {
                            setDraggedItem(null);
                            setActiveDropZone(null);
                          }}
                          className={cn(
                            "p-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing group hover:shadow-md",
                            cat.bgColor,
                            cat.borderColor,
                            "hover:border-white/30"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <GripVertical className="w-3.5 h-3.5 text-slate-400 group-hover:text-white shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">{item.title}</div>
                              <div className="text-[10px] text-slate-400 truncate">{item.subtitle}</div>
                            </div>
                          </div>

                          <button aria-label="Add to loop"
                            type="button"
                            onClick={() => handleQuickIntegrate(item.template)}
                            className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-[10px] font-bold transition-colors flex items-center gap-1 shrink-0"
                            title="Add to loop"
                          >
                            <Plus className="w-3 h-3" /> Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Canvas Area: Delegated to the dedicated BlockWorkspace component */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold uppercase tracking-wider text-[11px] text-slate-300">
                  BlockWorkspace Canvas
                </span>
                <span className="text-[11px] text-slate-500">
                  Click any block to inspect and synchronize with C++ code
                </span>
              </div>

              <BlockWorkspace
                blocks={blocks}
                validationWarnings={validationWarnings}
                selectedBlockId={selectedBlockId}
                onSelectBlock={setSelectedBlockId}
                onUpdateBlockParam={handleUpdateBlockParam}
                onDeleteBlock={handleDeleteBlock}
                onDuplicateBlock={handleDuplicateBlock}
                onAutoFixWarning={handleAutoFix}
                onDropOnTarget={handleDropOnTarget}
                onResetBlocks={handleResetToCircuit}
                draggedItem={draggedItem}
                setDraggedItem={setDraggedItem}
                activeDropZone={activeDropZone}
                setActiveDropZone={setActiveDropZone}
              />
            </div>
          </div>
        )}

        {/* ===================== TEXT-BASED CODE COLUMN ===================== */}
        {(viewMode === 'text' || viewMode === 'both') && (
          <div className={cn(
            "p-5 space-y-4 bg-black/40 flex flex-col justify-between",
            viewMode === 'both' ? "lg:col-span-5" : "col-span-1"
          )}>
            <div className="space-y-3">
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-400">
                  <Terminal className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Arduino C++ Source
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button aria-label="Burn code to simulated Arduino MCU"
                    type="button"
                    onClick={handleBurnToSimulator}
                    disabled={isBurning}
                    className="px-2.5 py-1 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-md transition-all select-none"
                    title="Burn code to simulated Arduino MCU"
                  >
                    <Flame className={cn("w-3.5 h-3.5", isBurning ? "animate-spin" : "fill-current")} />
                    <span>{isBurning ? 'Burning...' : 'Burn Code'}</span>
                  </button>

                  {isTextDirty && (
                    <button aria-label="Discard text edits and re-sync from visual block canvas"
                      type="button"
                      onClick={handleResyncFromBlocks}
                      className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 rounded-lg text-xs font-semibold text-amber-200 flex items-center gap-1 transition-all"
                      title="Discard text edits and re-sync from visual block canvas"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Re-sync Blocks</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="px-2.5 py-1 bg-white/5 hover:bg-white/15 border border-white/10 rounded-lg text-xs font-semibold text-slate-300 hover:text-white flex items-center gap-1.5 transition-all"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied!' : 'Copy'}</span>
                  </button>

                  <button aria-label="Download .ino for Arduino IDE"
                    type="button"
                    onClick={handleDownloadIno}
                    className="px-2.5 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-lg text-xs font-semibold text-cyan-300 flex items-center gap-1.5 transition-all"
                    title="Download .ino for Arduino IDE"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>.ino</span>
                  </button>
                </div>
              </div>

              {/* Synchronized Code Viewer with Line Highlights */}
              <div className="bg-[#080a0e] rounded-xl border border-white/10 overflow-hidden">
                <div className="max-h-[580px] overflow-y-auto divide-y divide-white/5">
                  {renderCodeLines()}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-500 font-mono">
              <span className="flex items-center gap-1.5 text-emerald-400/90">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Synchronized with BlockWorkspace
              </span>
              <span>{(isTextDirty ? editableCode : compiledCode).split('\n').length} lines</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

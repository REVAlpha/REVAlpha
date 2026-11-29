import React, { useState, useEffect, useMemo, useRef, useCallback, memo } from "react";
import { createRoot } from "react-dom/client";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell as PieCell,
  ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, Legend, ComposedChart, Treemap, FunnelChart, Funnel, LabelList, ReferenceLine,
} from "recharts";
import {
  Search, Mic, MicOff, Undo2, Redo2, Upload, Download, Bold, Italic, AlignLeft, AlignCenter, AlignRight,
  Palette, IndianRupee, DollarSign, Percent, CheckSquare, Tag, BarChart3, Bot, Table2, MessageCircle, Moon, Sun,
  Plus, X, Copy, Trash2, Pencil, ChevronDown, ChevronRight, Sparkles, Send, Lock, Filter, ArrowDownAZ, ArrowUpAZ,
  Scissors, ClipboardPaste, Eraser, Rows3, Columns3, SlidersHorizontal, Target, ScanEye, ShieldCheck, History,
  Presentation, GitCompare, RotateCcw, Save, FileSpreadsheet, FileJson, FileText, FilePlus2, Wand2, Hash,
  AlertTriangle, CircleDot, Info, Check, Replace, ListFilter, PaintBucket, Type, Gauge, Camera, Eye, EyeOff,
  LayoutPanelLeft, PanelBottom, PanelRight, Command, Keyboard, CornerDownLeft, Image as ImageIcon, LineChart as LineIcon,
  PieChart as PieIcon, AreaChart as AreaIcon, ScatterChart as ScatterIcon, Calculator, Snowflake, Split, CopyMinus, Highlighter,
  ArrowDownToLine, Languages, Zap, CalendarDays, StickyNote, ListOrdered, Kanban, GanttChart, LayoutGrid, Settings2, ClipboardList, Workflow, ChevronLeft, ExternalLink, Users, Wifi, WifiOff, CloudUpload, Layers, Sigma, Braces,
} from "lucide-react";
import * as XLSX from "xlsx-js-style";

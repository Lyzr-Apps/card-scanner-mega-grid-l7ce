'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { callAIAgent, uploadFiles } from '@/lib/aiAgent';
import type { AIAgentResponse } from '@/lib/aiAgent';
import {
  HiCamera,
  HiSquares2X2,
  HiChartBar,
  HiUser,
  HiMagnifyingGlass,
  HiArrowTrendingUp,
  HiArrowTrendingDown,
  HiArrowPath,
  HiShare,
  HiPlus,
  HiChevronLeft,
  HiXMark,
  HiFunnel,
  HiBarsArrowDown,
  HiPhoto,
  HiBolt,
  HiShieldCheck,
  HiClock,
  HiExclamationTriangle,
  HiCheckCircle,
  HiStar,
  HiCurrencyDollar,
  HiArrowsUpDown,
  HiEye,
  HiDocumentText,
} from 'react-icons/hi2';
import {
  BiTargetLock,
  BiLayer,
} from 'react-icons/bi';

// ──────────────────────────────────
// AGENT IDS
// ──────────────────────────────────
const MANAGER_AGENT_ID = '6998baefe5ae4890f6e2bea6';
const PORTFOLIO_AGENT_ID = '6998baf0a84911a83d1ac15d';

// ──────────────────────────────────
// TYPE DEFINITIONS
// ──────────────────────────────────
interface CardIdentity {
  card_name: string;
  set_name: string;
  edition: string;
  year: string;
  category: string;
  rarity: string;
  print_run: string;
  counterfeit_probability: number;
  confidence_score: number;
  flagged_anomalies: string[];
}

interface Grading {
  overall_grade: number;
  grade_label: string;
  centering_score: number;
  corners_score: number;
  edges_score: number;
  surface_score: number;
  psa_population: number;
  bgs_population: number;
  estimated_graded_value: number;
}

interface MarketplacePrice {
  marketplace: string;
  last_sold_price: number;
  last_sold_date: string;
  listing_url: string;
}

interface PricePoint {
  date: string;
  price: number;
}

interface Pricing {
  fair_market_value: number;
  price_low: number;
  price_mid: number;
  price_high: number;
  trend_direction: string;
  trend_percentage: number;
  sale_recommendation: string;
  marketplace_prices: MarketplacePrice[];
  price_history: PricePoint[];
}

interface ScanResult {
  card_identity: CardIdentity;
  grading: Grading;
  pricing: Pricing;
  summary: string;
  scanned_at?: string;
  image_url?: string;
}

interface PortfolioCard {
  card_name: string;
  set_name: string;
  category: string;
  current_value: number;
  purchase_price: number;
  grade_estimate: number;
  trend_direction: string;
  trend_percentage: number;
  sale_recommendation: string;
  price_history: PricePoint[];
}

interface SaleAlert {
  card_name: string;
  current_value: number;
  reason: string;
  urgency: string;
}

interface PortfolioData {
  total_portfolio_value: number;
  total_cards: number;
  value_change_30d: number;
  value_change_percentage: number;
  portfolio_history: { date: string; value: number }[];
  cards: PortfolioCard[];
  sale_alerts: SaleAlert[];
  summary: string;
}

type TabType = 'scan' | 'collection' | 'market' | 'profile';
type ViewType = 'main' | 'report' | 'card_detail';

// ──────────────────────────────────
// HELPER: Parse agent response
// ──────────────────────────────────
function parseAgentResult(result: AIAgentResponse): Record<string, unknown> | null {
  if (!result.success) return null;
  let data: unknown = result.response?.result;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (data && typeof data === 'object') return data as Record<string, unknown>;
  return null;
}

// ──────────────────────────────────
// HELPER: localStorage
// ──────────────────────────────────
function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {}
  return fallback;
}
function saveToStorage(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// ──────────────────────────────────
// Mini SVG Sparkline
// ──────────────────────────────────
function MiniChart({
  data,
  width = 120,
  height = 40,
  color = 'hsl(265,89%,72%)',
  fill = false,
}: {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
}) {
  if (!data || data.length < 2) return <div className="w-full h-full" />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 4) - 2;
    return `${x},${y}`;
  });
  const pathD = `M${pts.join(' L')}`;
  const fillD = `${pathD} L${width},${height} L0,${height} Z`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      {fill && (
        <path d={fillD} fill={color} fillOpacity={0.15} />
      )}
      <path d={pathD} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ──────────────────────────────────
// Progress Ring
// ──────────────────────────────────
function ProgressRing({
  score,
  max = 10,
  size = 48,
  label,
}: {
  score: number;
  max?: number;
  size?: number;
  label: string;
}) {
  const pct = Math.min((score / max) * 100, 100);
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(232,16%,28%)" strokeWidth={4} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="hsl(265,89%,72%)"
          strokeWidth={4}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700"
        />
      </svg>
      <span className="text-xs font-semibold text-[hsl(60,30%,96%)]">{score.toFixed(1)}</span>
      <span className="text-[10px] text-[hsl(228,10%,62%)]">{label}</span>
    </div>
  );
}

// ──────────────────────────────────
// Trend Badge
// ──────────────────────────────────
function TrendBadge({ direction, percentage }: { direction: string; percentage: number }) {
  const dir = direction?.toLowerCase();
  const isUp = dir === 'up' || dir === 'rising';
  const isDown = dir === 'down' || dir === 'falling' || dir === 'declining';
  const bg = isUp
    ? 'bg-[hsl(135,94%,60%)]/15 text-[hsl(135,94%,60%)]'
    : isDown
    ? 'bg-[hsl(326,100%,68%)]/15 text-[hsl(326,100%,68%)]'
    : 'bg-[hsl(191,97%,70%)]/15 text-[hsl(191,97%,70%)]';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${bg}`}>
      {isUp ? <HiArrowTrendingUp className="w-3 h-3" /> : isDown ? <HiArrowTrendingDown className="w-3 h-3" /> : <HiArrowsUpDown className="w-3 h-3" />}
      {Math.abs(percentage || 0).toFixed(1)}%
    </span>
  );
}

// ──────────────────────────────────
// Sale Recommendation Badge
// ──────────────────────────────────
function SaleBadge({ rec }: { rec: string }) {
  const r = (rec || '').toUpperCase();
  let bg = 'bg-[hsl(191,97%,70%)]/15 text-[hsl(191,97%,70%)]';
  if (r.includes('SELL')) bg = 'bg-[hsl(135,94%,60%)]/15 text-[hsl(135,94%,60%)]';
  else if (r.includes('BUY')) bg = 'bg-[hsl(265,89%,72%)]/15 text-[hsl(265,89%,72%)]';
  return (
    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${bg}`}>
      {r || 'HOLD'}
    </span>
  );
}

// ──────────────────────────────────
// Category Badge
// ──────────────────────────────────
function CategoryBadge({ category }: { category: string }) {
  const c = (category || '').toLowerCase();
  let col = 'bg-[hsl(265,89%,72%)]/15 text-[hsl(265,89%,72%)]';
  if (c.includes('pokemon') || c.includes('pokémon')) col = 'bg-[hsl(31,100%,65%)]/15 text-[hsl(31,100%,65%)]';
  else if (c.includes('magic') || c.includes('mtg')) col = 'bg-[hsl(191,97%,70%)]/15 text-[hsl(191,97%,70%)]';
  else if (c.includes('yu-gi') || c.includes('yugioh')) col = 'bg-[hsl(326,100%,68%)]/15 text-[hsl(326,100%,68%)]';
  else if (c.includes('baseball') || c.includes('basketball') || c.includes('football') || c.includes('soccer') || c.includes('sport'))
    col = 'bg-[hsl(135,94%,60%)]/15 text-[hsl(135,94%,60%)]';
  return <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${col}`}>{category}</span>;
}

// ──────────────────────────────────
// Skeleton Loader
// ──────────────────────────────────
function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-[hsl(232,16%,28%)] rounded-[0.875rem] ${className}`} />;
}

// ──────────────────────────────────
// Scan Loading Overlay
// ──────────────────────────────────
function ScanLoading({ stage }: { stage: string }) {
  const stages = ['Uploading image...', 'Identifying card...', 'Assessing condition...', 'Aggregating prices...', 'Building report...'];
  const currentIdx = stages.indexOf(stage);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-8 max-w-sm w-full mx-4 shadow-xl shadow-black/40 border border-[hsl(232,16%,28%)]">
        <div className="flex items-center justify-center mb-6">
          <div className="relative">
            <div className="w-16 h-16 rounded-full border-4 border-[hsl(232,16%,28%)] border-t-[hsl(265,89%,72%)] animate-spin" />
            <BiTargetLock className="absolute inset-0 m-auto w-6 h-6 text-[hsl(265,89%,72%)]" />
          </div>
        </div>
        <h3 className="text-center text-lg font-bold text-[hsl(60,30%,96%)] mb-4">Analyzing Card</h3>
        <div className="space-y-2">
          {stages.map((s, i) => (
            <div key={s} className="flex items-center gap-3">
              {i < currentIdx ? (
                <HiCheckCircle className="w-4 h-4 text-[hsl(135,94%,60%)] flex-shrink-0" />
              ) : i === currentIdx ? (
                <div className="w-4 h-4 rounded-full border-2 border-[hsl(265,89%,72%)] border-t-transparent animate-spin flex-shrink-0" />
              ) : (
                <div className="w-4 h-4 rounded-full border-2 border-[hsl(232,16%,28%)] flex-shrink-0" />
              )}
              <span className={`text-sm ${i <= currentIdx ? 'text-[hsl(60,30%,96%)]' : 'text-[hsl(228,10%,62%)]'}`}>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────
// MARKET SAMPLE DATA
// ──────────────────────────────────
const MARKET_CATEGORIES = ['All', 'Pokemon', 'MTG', 'Yu-Gi-Oh', 'Baseball', 'Basketball', 'Football', 'Soccer'];

const SAMPLE_MARKET_DATA = [
  { card_name: 'Charizard Base Set Holo', category: 'Pokemon', price: 42500, change: 12.4, trend: 'up' },
  { card_name: 'Black Lotus Alpha', category: 'MTG', price: 185000, change: 5.2, trend: 'up' },
  { card_name: 'Blue-Eyes White Dragon LOB', category: 'Yu-Gi-Oh', price: 8900, change: -3.1, trend: 'down' },
  { card_name: 'Mickey Mantle 1952 Topps', category: 'Baseball', price: 125000, change: 8.7, trend: 'up' },
  { card_name: 'LeBron James Rookie PSA 10', category: 'Basketball', price: 78000, change: -1.8, trend: 'down' },
  { card_name: 'Tom Brady Rookie PSA 10', category: 'Football', price: 45000, change: 6.3, trend: 'up' },
  { card_name: 'Pikachu Illustrator', category: 'Pokemon', price: 375000, change: 15.2, trend: 'up' },
  { card_name: 'Ancestral Recall Beta', category: 'MTG', price: 32000, change: 2.1, trend: 'up' },
  { card_name: 'Dark Magician SDY', category: 'Yu-Gi-Oh', price: 3200, change: -5.4, trend: 'down' },
  { card_name: 'Lionel Messi Topps Chrome', category: 'Soccer', price: 12500, change: 22.1, trend: 'up' },
  { card_name: 'Mewtwo Base Set Holo', category: 'Pokemon', price: 6800, change: 4.2, trend: 'up' },
  { card_name: 'Jeter 1993 SP Foil', category: 'Baseball', price: 28000, change: -2.3, trend: 'down' },
];

// ──────────────────────────────────
// MAIN PAGE COMPONENT
// ──────────────────────────────────
export default function CardVaultAI() {
  // Navigation
  const [activeTab, setActiveTab] = useState<TabType>('scan');
  const [activeView, setActiveView] = useState<ViewType>('main');

  // Scan state
  const [scanning, setScanning] = useState(false);
  const [scanStage, setScanStage] = useState('');
  const [currentScanResult, setCurrentScanResult] = useState<ScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [textQuery, setTextQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Collection/Portfolio state
  const [collection, setCollection] = useState<ScanResult[]>([]);
  const [scanHistory, setScanHistory] = useState<ScanResult[]>([]);
  const [recentScans, setRecentScans] = useState<ScanResult[]>([]);
  const [portfolioData, setPortfolioData] = useState<PortfolioData | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [selectedCollectionCard, setSelectedCollectionCard] = useState<ScanResult | null>(null);

  // Collection filters
  const [collectionFilter, setCollectionFilter] = useState('All');
  const [collectionSort, setCollectionSort] = useState('value');

  // Market state
  const [marketCategory, setMarketCategory] = useState('All');

  // Profile state
  const [defaultCategory, setDefaultCategory] = useState('All');

  // Load from localStorage on mount
  useEffect(() => {
    setCollection(loadFromStorage<ScanResult[]>('cardvault_collection', []));
    setScanHistory(loadFromStorage<ScanResult[]>('cardvault_scan_history', []));
    setRecentScans(loadFromStorage<ScanResult[]>('cardvault_recent_scans', []));
    setDefaultCategory(loadFromStorage<string>('cardvault_default_category', 'All'));
  }, []);

  // ──────────────────────────────────
  // SCAN HANDLERS
  // ──────────────────────────────────
  const performScan = useCallback(async (message: string, assetIds?: string[]) => {
    setScanning(true);
    setScanError(null);
    setScanStage('Identifying card...');

    try {
      const opts = assetIds && assetIds.length > 0 ? { assets: assetIds } : undefined;
      setTimeout(() => setScanStage('Assessing condition...'), 3000);
      setTimeout(() => setScanStage('Aggregating prices...'), 6000);
      setTimeout(() => setScanStage('Building report...'), 9000);

      const result = await callAIAgent(message, MANAGER_AGENT_ID, opts);
      const data = parseAgentResult(result);

      if (data) {
        const scanResult: ScanResult = {
          card_identity: (data.card_identity as CardIdentity) || {
            card_name: 'Unknown Card',
            set_name: '',
            edition: '',
            year: '',
            category: '',
            rarity: '',
            print_run: '',
            counterfeit_probability: 0,
            confidence_score: 0,
            flagged_anomalies: [],
          },
          grading: (data.grading as Grading) || {
            overall_grade: 0,
            grade_label: '',
            centering_score: 0,
            corners_score: 0,
            edges_score: 0,
            surface_score: 0,
            psa_population: 0,
            bgs_population: 0,
            estimated_graded_value: 0,
          },
          pricing: (data.pricing as Pricing) || {
            fair_market_value: 0,
            price_low: 0,
            price_mid: 0,
            price_high: 0,
            trend_direction: 'stable',
            trend_percentage: 0,
            sale_recommendation: 'HOLD',
            marketplace_prices: [],
            price_history: [],
          },
          summary: (data.summary as string) || '',
          scanned_at: new Date().toISOString(),
        };

        setCurrentScanResult(scanResult);
        setActiveView('report');

        // Update recent scans
        const updated = [scanResult, ...recentScans].slice(0, 5);
        setRecentScans(updated);
        saveToStorage('cardvault_recent_scans', updated);

        // Update scan history
        const hist = [scanResult, ...scanHistory];
        setScanHistory(hist);
        saveToStorage('cardvault_scan_history', hist);
      } else {
        setScanError(result.error || 'Failed to analyze card. Please try again.');
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setScanning(false);
      setScanStage('');
    }
  }, [recentScans, scanHistory]);

  const handleFileScan = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setScanStage('Uploading image...');
    setScanError(null);

    try {
      const uploadResult = await uploadFiles(file);
      if (uploadResult.success && uploadResult.asset_ids.length > 0) {
        await performScan(
          'Scan and analyze this trading card. Identify the card name, set, edition, rarity, and print run. Assess its condition including centering, corners, edges, and surface. Provide pricing from eBay, TCGPlayer, Cardmarket, StockX, PWCC, Goldin, and 130Point with fair market value and sale recommendation.',
          uploadResult.asset_ids
        );
      } else {
        setScanError('Failed to upload image. Please try again.');
        setScanning(false);
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Upload failed.');
      setScanning(false);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [performScan]);

  const handleTextScan = useCallback(async () => {
    if (!textQuery.trim()) return;
    await performScan(
      `Identify and analyze this trading card: "${textQuery.trim()}". Provide the card name, set, edition, rarity, print run, condition assessment with PSA/BGS grade estimate, and comprehensive pricing from eBay, TCGPlayer, Cardmarket, StockX, PWCC, Goldin, and 130Point. Include fair market value, price range, trends, and sale recommendation.`
    );
    setTextQuery('');
  }, [textQuery, performScan]);

  const addToCollection = useCallback(() => {
    if (!currentScanResult) return;
    const updated = [currentScanResult, ...collection];
    setCollection(updated);
    saveToStorage('cardvault_collection', updated);
  }, [currentScanResult, collection]);

  const shareReport = useCallback(() => {
    if (!currentScanResult) return;
    const text = `CardVault AI Report: ${currentScanResult.card_identity.card_name} | ${currentScanResult.card_identity.set_name} | Grade: ${currentScanResult.grading.overall_grade} ${currentScanResult.grading.grade_label} | FMV: $${currentScanResult.pricing.fair_market_value?.toLocaleString()} | ${currentScanResult.pricing.sale_recommendation}`;
    navigator.clipboard?.writeText(text);
  }, [currentScanResult]);

  // ──────────────────────────────────
  // PORTFOLIO HANDLER
  // ──────────────────────────────────
  const loadPortfolio = useCallback(async () => {
    setPortfolioLoading(true);
    try {
      const collectionSummary = collection.map(c => `${c.card_identity.card_name} (${c.card_identity.set_name})`).join(', ');
      const result = await callAIAgent(
        `Show my complete card collection portfolio with values, trends, and sale recommendations. My collection includes: ${collectionSummary || 'No cards yet. Provide a sample portfolio overview.'}`,
        PORTFOLIO_AGENT_ID
      );
      const data = parseAgentResult(result);
      if (data) {
        setPortfolioData({
          total_portfolio_value: (data.total_portfolio_value as number) || 0,
          total_cards: (data.total_cards as number) || collection.length,
          value_change_30d: (data.value_change_30d as number) || 0,
          value_change_percentage: (data.value_change_percentage as number) || 0,
          portfolio_history: Array.isArray(data.portfolio_history) ? data.portfolio_history as { date: string; value: number }[] : [],
          cards: Array.isArray(data.cards) ? data.cards as PortfolioCard[] : [],
          sale_alerts: Array.isArray(data.sale_alerts) ? data.sale_alerts as SaleAlert[] : [],
          summary: (data.summary as string) || '',
        });
      }
    } catch {}
    setPortfolioLoading(false);
  }, [collection]);

  useEffect(() => {
    if (activeTab === 'collection' && !portfolioData && !portfolioLoading) {
      loadPortfolio();
    }
  }, [activeTab, portfolioData, portfolioLoading, loadPortfolio]);

  // ──────────────────────────────────
  // FILTERED MARKET DATA
  // ──────────────────────────────────
  const filteredMarketData = marketCategory === 'All'
    ? SAMPLE_MARKET_DATA
    : SAMPLE_MARKET_DATA.filter(d => d.category.toLowerCase().includes(marketCategory.toLowerCase()));

  const topMovers = [...filteredMarketData].filter(d => d.trend === 'up').sort((a, b) => b.change - a.change);
  const biggestDrops = [...filteredMarketData].filter(d => d.trend === 'down').sort((a, b) => a.change - b.change);

  // ──────────────────────────────────
  // FILTERED COLLECTION
  // ──────────────────────────────────
  const filteredCollection = collection.filter(c => {
    if (collectionFilter === 'All') return true;
    return c.card_identity.category?.toLowerCase().includes(collectionFilter.toLowerCase());
  }).sort((a, b) => {
    if (collectionSort === 'value') return (b.pricing.fair_market_value || 0) - (a.pricing.fair_market_value || 0);
    if (collectionSort === 'grade') return (b.grading.overall_grade || 0) - (a.grading.overall_grade || 0);
    if (collectionSort === 'recent') return new Date(b.scanned_at || 0).getTime() - new Date(a.scanned_at || 0).getTime();
    return 0;
  });

  // ──────────────────────────────────
  // RENDER: SCAN SCREEN
  // ──────────────────────────────────
  const renderScanScreen = () => (
    <div className="flex flex-col h-full">
      {/* Camera Viewfinder Area */}
      <div className="relative flex-1 flex items-center justify-center bg-[hsl(231,18%,10%)] mx-4 mt-4 rounded-[0.875rem] border border-[hsl(232,16%,28%)] overflow-hidden min-h-[280px]">
        {/* Background pattern */}
        <div className="absolute inset-0 opacity-5">
          <div className="w-full h-full" style={{ backgroundImage: 'radial-gradient(circle, hsl(265,89%,72%) 1px, transparent 1px)', backgroundSize: '20px 20px' }} />
        </div>

        {/* Card alignment frame */}
        <div className="relative w-56 h-80 border-2 border-dashed border-[hsl(265,89%,72%)] rounded-xl flex items-center justify-center"
          style={{ animation: 'pulse 2s ease-in-out infinite' }}>
          <div className="absolute -top-1 -left-1 w-6 h-6 border-t-2 border-l-2 border-[hsl(265,89%,72%)] rounded-tl-lg" />
          <div className="absolute -top-1 -right-1 w-6 h-6 border-t-2 border-r-2 border-[hsl(265,89%,72%)] rounded-tr-lg" />
          <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-2 border-l-2 border-[hsl(265,89%,72%)] rounded-bl-lg" />
          <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-2 border-r-2 border-[hsl(265,89%,72%)] rounded-br-lg" />
          <div className="text-center">
            <BiTargetLock className="w-10 h-10 text-[hsl(265,89%,72%)] mx-auto mb-2 opacity-60" />
            <p className="text-sm text-[hsl(228,10%,62%)]">Position card here</p>
          </div>
        </div>
      </div>

      {/* Text search */}
      <div className="px-4 mt-4">
        <div className="flex items-center gap-2 bg-[hsl(232,16%,18%)] rounded-[0.875rem] border border-[hsl(232,16%,28%)] p-1">
          <HiMagnifyingGlass className="w-5 h-5 text-[hsl(228,10%,62%)] ml-3" />
          <input
            type="text"
            placeholder="Or type card name to search..."
            value={textQuery}
            onChange={e => setTextQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleTextScan()}
            className="flex-1 bg-transparent text-[hsl(60,30%,96%)] text-sm placeholder:text-[hsl(228,10%,62%)] outline-none py-3"
          />
          {textQuery && (
            <button
              onClick={handleTextScan}
              className="bg-[hsl(265,89%,72%)] text-white px-4 py-2 rounded-[0.625rem] text-sm font-semibold hover:opacity-90 transition-opacity mr-1"
            >
              Search
            </button>
          )}
        </div>
      </div>

      {/* Scan Button + Gallery */}
      <div className="px-4 mt-4 flex gap-3">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 bg-[hsl(265,89%,72%)] text-white py-4 rounded-[0.875rem] font-bold text-lg shadow-xl shadow-[hsl(265,89%,72%)]/20 hover:shadow-[hsl(265,89%,72%)]/30 transition-all flex items-center justify-center gap-3 active:scale-[0.98]"
        >
          <HiCamera className="w-6 h-6" />
          Scan Card
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="bg-[hsl(232,16%,18%)] text-[hsl(60,30%,96%)] p-4 rounded-[0.875rem] border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors"
        >
          <HiPhoto className="w-6 h-6" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileScan}
          className="hidden"
        />
      </div>

      {/* Error */}
      {scanError && (
        <div className="mx-4 mt-3 bg-[hsl(0,100%,62%)]/10 border border-[hsl(0,100%,62%)]/30 rounded-[0.875rem] p-4 flex items-start gap-3">
          <HiExclamationTriangle className="w-5 h-5 text-[hsl(0,100%,62%)] flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-[hsl(0,100%,62%)]">{scanError}</p>
            <button
              onClick={() => { setScanError(null); fileInputRef.current?.click(); }}
              className="text-xs text-[hsl(265,89%,72%)] font-semibold mt-1 hover:underline"
            >
              Try Again
            </button>
          </div>
        </div>
      )}

      {/* Recent Scans Carousel */}
      {recentScans.length > 0 && (
        <div className="px-4 mt-4 mb-4">
          <h3 className="text-sm font-semibold text-[hsl(228,10%,62%)] mb-3 flex items-center gap-2">
            <HiClock className="w-4 h-4" />
            Recent Scans
          </h3>
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-thin">
            {recentScans.map((scan, i) => (
              <button
                key={i}
                onClick={() => { setCurrentScanResult(scan); setActiveView('report'); }}
                className="flex-shrink-0 w-32 bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-3 border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors shadow-lg shadow-black/20"
              >
                <div className="w-full h-16 bg-[hsl(232,16%,28%)] rounded-lg mb-2 flex items-center justify-center">
                  <BiLayer className="w-6 h-6 text-[hsl(228,10%,62%)]" />
                </div>
                <p className="text-xs text-[hsl(60,30%,96%)] font-semibold truncate">{scan.card_identity?.card_name || 'Card'}</p>
                <p className="text-[10px] text-[hsl(135,94%,60%)] font-bold mt-0.5">
                  ${(scan.pricing?.fair_market_value || 0).toLocaleString()}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // ──────────────────────────────────
  // RENDER: CARD REPORT SCREEN
  // ──────────────────────────────────
  const renderReportScreen = () => {
    if (!currentScanResult) return null;
    const { card_identity, grading, pricing } = currentScanResult;
    const isInCollection = collection.some(c => c.card_identity?.card_name === card_identity?.card_name && c.card_identity?.set_name === card_identity?.set_name);

    return (
      <div className="flex flex-col h-full overflow-y-auto pb-32">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          <button
            onClick={() => setActiveView('main')}
            className="p-2 bg-[hsl(232,16%,18%)] rounded-xl border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors"
          >
            <HiChevronLeft className="w-5 h-5 text-[hsl(60,30%,96%)]" />
          </button>
          <h2 className="text-lg font-bold text-[hsl(60,30%,96%)] flex-1">Card Report</h2>
          <HiCheckCircle className="w-5 h-5 text-[hsl(135,94%,60%)]" />
        </div>

        {/* Hero Card Name */}
        <div className="px-4 mb-4">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-5 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <h1 className="text-2xl font-bold text-[hsl(60,30%,96%)] leading-tight">{card_identity?.card_name || 'Unknown Card'}</h1>
                <p className="text-sm text-[hsl(228,10%,62%)] mt-1">{card_identity?.set_name} {card_identity?.edition && `- ${card_identity.edition}`}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-[hsl(135,94%,60%)]">${(pricing?.fair_market_value || 0).toLocaleString()}</p>
                <p className="text-xs text-[hsl(228,10%,62%)]">Fair Market Value</p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap mt-3">
              <CategoryBadge category={card_identity?.category || ''} />
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[hsl(135,94%,60%)]/15 text-[hsl(135,94%,60%)]">{card_identity?.rarity || 'N/A'}</span>
              {card_identity?.year && <span className="text-xs text-[hsl(228,10%,62%)]">{card_identity.year}</span>}
              {card_identity?.print_run && <span className="text-xs text-[hsl(228,10%,62%)]">Run: {card_identity.print_run}</span>}
            </div>
          </div>
        </div>

        {/* Identity Panel */}
        <div className="px-4 mb-3">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <div className="flex items-center gap-2 mb-3">
              <HiDocumentText className="w-4 h-4 text-[hsl(265,89%,72%)]" />
              <h3 className="text-sm font-bold text-[hsl(60,30%,96%)]">Identity</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><p className="text-[10px] text-[hsl(228,10%,62%)] uppercase tracking-wider">Set</p><p className="text-sm text-[hsl(60,30%,96%)] font-semibold">{card_identity?.set_name || 'N/A'}</p></div>
              <div><p className="text-[10px] text-[hsl(228,10%,62%)] uppercase tracking-wider">Edition</p><p className="text-sm text-[hsl(60,30%,96%)] font-semibold">{card_identity?.edition || 'N/A'}</p></div>
              <div><p className="text-[10px] text-[hsl(228,10%,62%)] uppercase tracking-wider">Category</p><p className="text-sm text-[hsl(60,30%,96%)] font-semibold">{card_identity?.category || 'N/A'}</p></div>
              <div><p className="text-[10px] text-[hsl(228,10%,62%)] uppercase tracking-wider">Rarity</p><p className="text-sm text-[hsl(60,30%,96%)] font-semibold">{card_identity?.rarity || 'N/A'}</p></div>
            </div>
          </div>
        </div>

        {/* Authenticity Panel */}
        <div className="px-4 mb-3">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <div className="flex items-center gap-2 mb-3">
              <HiShieldCheck className="w-4 h-4 text-[hsl(265,89%,72%)]" />
              <h3 className="text-sm font-bold text-[hsl(60,30%,96%)]">Authenticity</h3>
            </div>
            {/* Counterfeit meter */}
            <div className="mb-3">
              <div className="flex justify-between mb-1">
                <span className="text-xs text-[hsl(228,10%,62%)]">Counterfeit Probability</span>
                <span className={`text-xs font-bold ${(card_identity?.counterfeit_probability || 0) < 20 ? 'text-[hsl(135,94%,60%)]' : (card_identity?.counterfeit_probability || 0) < 50 ? 'text-[hsl(31,100%,65%)]' : 'text-[hsl(0,100%,62%)]'}`}>
                  {card_identity?.counterfeit_probability || 0}%
                </span>
              </div>
              <div className="w-full h-2 bg-[hsl(232,16%,28%)] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${(card_identity?.counterfeit_probability || 0) < 20 ? 'bg-[hsl(135,94%,60%)]' : (card_identity?.counterfeit_probability || 0) < 50 ? 'bg-[hsl(31,100%,65%)]' : 'bg-[hsl(0,100%,62%)]'}`}
                  style={{ width: `${Math.min(card_identity?.counterfeit_probability || 0, 100)}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-[hsl(228,10%,62%)]">Confidence Score</span>
              <span className="text-sm font-bold text-[hsl(135,94%,60%)]">{card_identity?.confidence_score || 0}%</span>
            </div>
            {Array.isArray(card_identity?.flagged_anomalies) && card_identity.flagged_anomalies.length > 0 && (
              <div className="mt-3 pt-3 border-t border-[hsl(232,16%,28%)]">
                <p className="text-xs text-[hsl(31,100%,65%)] font-semibold mb-1">Flagged Anomalies</p>
                {card_identity.flagged_anomalies.map((a, i) => (
                  <p key={i} className="text-xs text-[hsl(228,10%,62%)] flex items-center gap-1.5">
                    <HiExclamationTriangle className="w-3 h-3 text-[hsl(31,100%,65%)]" />
                    {a}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Grading Panel */}
        <div className="px-4 mb-3">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <div className="flex items-center gap-2 mb-4">
              <HiStar className="w-4 h-4 text-[hsl(265,89%,72%)]" />
              <h3 className="text-sm font-bold text-[hsl(60,30%,96%)]">Grade Estimate</h3>
            </div>
            {/* Main grade */}
            <div className="flex items-center gap-6 mb-5">
              <div className="relative">
                <svg width={80} height={80} className="-rotate-90">
                  <circle cx={40} cy={40} r={34} fill="none" stroke="hsl(232,16%,28%)" strokeWidth={6} />
                  <circle
                    cx={40} cy={40} r={34} fill="none" stroke="hsl(265,89%,72%)" strokeWidth={6}
                    strokeDasharray={2 * Math.PI * 34}
                    strokeDashoffset={(2 * Math.PI * 34) - ((grading?.overall_grade || 0) / 10) * (2 * Math.PI * 34)}
                    strokeLinecap="round"
                    className="transition-all duration-1000"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-xl font-bold text-[hsl(265,89%,72%)]">{grading?.overall_grade || 0}</span>
                </div>
              </div>
              <div>
                <p className="text-lg font-bold text-[hsl(60,30%,96%)]">{grading?.grade_label || 'N/A'}</p>
                <p className="text-xs text-[hsl(228,10%,62%)]">PSA Scale Estimate</p>
                <div className="flex gap-4 mt-2">
                  <div><p className="text-[10px] text-[hsl(228,10%,62%)]">PSA Pop</p><p className="text-sm font-bold text-[hsl(60,30%,96%)]">{(grading?.psa_population || 0).toLocaleString()}</p></div>
                  <div><p className="text-[10px] text-[hsl(228,10%,62%)]">BGS Pop</p><p className="text-sm font-bold text-[hsl(60,30%,96%)]">{(grading?.bgs_population || 0).toLocaleString()}</p></div>
                </div>
              </div>
            </div>
            {/* Condition breakdown */}
            <div className="flex justify-between">
              <ProgressRing score={grading?.centering_score || 0} label="Center" />
              <ProgressRing score={grading?.corners_score || 0} label="Corners" />
              <ProgressRing score={grading?.edges_score || 0} label="Edges" />
              <ProgressRing score={grading?.surface_score || 0} label="Surface" />
            </div>
            {grading?.estimated_graded_value ? (
              <div className="mt-4 pt-3 border-t border-[hsl(232,16%,28%)] flex justify-between items-center">
                <span className="text-xs text-[hsl(228,10%,62%)]">Estimated Graded Value</span>
                <span className="text-lg font-bold text-[hsl(135,94%,60%)]">${(grading.estimated_graded_value).toLocaleString()}</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Pricing Panel */}
        <div className="px-4 mb-3">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <div className="flex items-center gap-2 mb-4">
              <HiCurrencyDollar className="w-4 h-4 text-[hsl(265,89%,72%)]" />
              <h3 className="text-sm font-bold text-[hsl(60,30%,96%)]">Pricing</h3>
            </div>

            {/* FMV + Trend + Recommendation */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-3xl font-bold text-[hsl(60,30%,96%)]">${(pricing?.fair_market_value || 0).toLocaleString()}</p>
                <p className="text-xs text-[hsl(228,10%,62%)]">Fair Market Value</p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <TrendBadge direction={pricing?.trend_direction || 'stable'} percentage={pricing?.trend_percentage || 0} />
                <SaleBadge rec={pricing?.sale_recommendation || 'HOLD'} />
              </div>
            </div>

            {/* Price Range Bar */}
            <div className="mb-4">
              <div className="flex justify-between text-[10px] text-[hsl(228,10%,62%)] mb-1">
                <span>Low: ${(pricing?.price_low || 0).toLocaleString()}</span>
                <span>Mid: ${(pricing?.price_mid || 0).toLocaleString()}</span>
                <span>High: ${(pricing?.price_high || 0).toLocaleString()}</span>
              </div>
              <div className="w-full h-2 bg-[hsl(232,16%,28%)] rounded-full overflow-hidden relative">
                <div className="absolute inset-0 bg-gradient-to-r from-[hsl(326,100%,68%)] via-[hsl(265,89%,72%)] to-[hsl(135,94%,60%)] rounded-full" />
                {pricing?.price_high > 0 && (
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-md border-2 border-[hsl(265,89%,72%)]"
                    style={{ left: `${Math.min(((pricing?.fair_market_value || 0) - (pricing?.price_low || 0)) / ((pricing?.price_high || 1) - (pricing?.price_low || 0)) * 100, 100)}%` }}
                  />
                )}
              </div>
            </div>

            {/* Sparkline Chart */}
            {Array.isArray(pricing?.price_history) && pricing.price_history.length > 1 && (
              <div className="mb-4">
                <p className="text-xs text-[hsl(228,10%,62%)] mb-2">Price Trend</p>
                <MiniChart
                  data={pricing.price_history.map(p => p.price)}
                  width={320}
                  height={60}
                  color="hsl(265,89%,72%)"
                  fill
                />
              </div>
            )}

            {/* Marketplace Prices Table */}
            {Array.isArray(pricing?.marketplace_prices) && pricing.marketplace_prices.length > 0 && (
              <div>
                <p className="text-xs text-[hsl(228,10%,62%)] mb-2 font-semibold">Marketplace Breakdown</p>
                <div className="space-y-1.5">
                  {pricing.marketplace_prices.map((mp, i) => (
                    <div key={i} className="flex items-center justify-between py-2 px-3 bg-[hsl(232,16%,24%)] rounded-lg">
                      <span className="text-xs text-[hsl(60,30%,96%)] font-medium">{mp.marketplace}</span>
                      <div className="text-right">
                        <span className="text-xs font-bold text-[hsl(60,30%,96%)]">${(mp.last_sold_price || 0).toLocaleString()}</span>
                        <span className="text-[10px] text-[hsl(228,10%,62%)] ml-2">{mp.last_sold_date}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Summary */}
        {currentScanResult.summary && (
          <div className="px-4 mb-3">
            <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
              <p className="text-sm text-[hsl(228,10%,62%)] leading-relaxed">{currentScanResult.summary}</p>
            </div>
          </div>
        )}

        {/* CTAs */}
        <div className="px-4 mb-6 flex gap-3">
          <button
            onClick={addToCollection}
            disabled={isInCollection}
            className={`flex-1 py-3 rounded-[0.875rem] font-semibold text-sm flex items-center justify-center gap-2 transition-all ${
              isInCollection
                ? 'bg-[hsl(232,16%,24%)] text-[hsl(228,10%,62%)] cursor-not-allowed'
                : 'bg-[hsl(265,89%,72%)] text-white shadow-xl shadow-[hsl(265,89%,72%)]/20 hover:shadow-[hsl(265,89%,72%)]/30 active:scale-[0.98]'
            }`}
          >
            <HiPlus className="w-4 h-4" />
            {isInCollection ? 'In Collection' : 'Add to Collection'}
          </button>
          <button
            onClick={shareReport}
            className="bg-[hsl(232,16%,18%)] text-[hsl(60,30%,96%)] px-4 py-3 rounded-[0.875rem] border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors"
          >
            <HiShare className="w-5 h-5" />
          </button>
          <button
            onClick={() => { setCurrentScanResult(null); setActiveView('main'); }}
            className="bg-[hsl(232,16%,18%)] text-[hsl(60,30%,96%)] px-4 py-3 rounded-[0.875rem] border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors"
          >
            <HiArrowPath className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  };

  // ──────────────────────────────────
  // RENDER: COLLECTION SCREEN
  // ──────────────────────────────────
  const renderCollectionScreen = () => {
    // Card detail modal
    if (selectedCollectionCard) {
      return (
        <div className="flex flex-col h-full overflow-y-auto pb-32">
          <div className="flex items-center gap-3 px-4 pt-4 pb-2">
            <button onClick={() => setSelectedCollectionCard(null)} className="p-2 bg-[hsl(232,16%,18%)] rounded-xl border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors">
              <HiChevronLeft className="w-5 h-5 text-[hsl(60,30%,96%)]" />
            </button>
            <h2 className="text-lg font-bold text-[hsl(60,30%,96%)] flex-1">{selectedCollectionCard.card_identity?.card_name}</h2>
          </div>
          {/* Re-use the report for the selected card */}
          <div className="px-4 space-y-3 pb-4">
            {/* Quick stats */}
            <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
              <div className="grid grid-cols-3 gap-4">
                <div className="text-center">
                  <p className="text-lg font-bold text-[hsl(60,30%,96%)]">${(selectedCollectionCard.pricing?.fair_market_value || 0).toLocaleString()}</p>
                  <p className="text-[10px] text-[hsl(228,10%,62%)]">Current Value</p>
                </div>
                <div className="text-center">
                  <p className="text-lg font-bold text-[hsl(265,89%,72%)]">{selectedCollectionCard.grading?.overall_grade || 0}</p>
                  <p className="text-[10px] text-[hsl(228,10%,62%)]">Grade</p>
                </div>
                <div className="text-center">
                  <TrendBadge direction={selectedCollectionCard.pricing?.trend_direction || 'stable'} percentage={selectedCollectionCard.pricing?.trend_percentage || 0} />
                  <p className="text-[10px] text-[hsl(228,10%,62%)] mt-1">Trend</p>
                </div>
              </div>
            </div>
            {/* Price History */}
            {Array.isArray(selectedCollectionCard.pricing?.price_history) && selectedCollectionCard.pricing.price_history.length > 1 && (
              <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
                <p className="text-sm font-bold text-[hsl(60,30%,96%)] mb-3">Price History</p>
                <MiniChart data={selectedCollectionCard.pricing.price_history.map(p => p.price)} width={320} height={80} color="hsl(265,89%,72%)" fill />
              </div>
            )}
            {/* Marketplace prices */}
            {Array.isArray(selectedCollectionCard.pricing?.marketplace_prices) && selectedCollectionCard.pricing.marketplace_prices.length > 0 && (
              <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
                <p className="text-sm font-bold text-[hsl(60,30%,96%)] mb-3">All Marketplace Prices</p>
                <div className="space-y-1.5">
                  {selectedCollectionCard.pricing.marketplace_prices.map((mp, i) => (
                    <div key={i} className="flex items-center justify-between py-2 px-3 bg-[hsl(232,16%,24%)] rounded-lg">
                      <span className="text-xs text-[hsl(60,30%,96%)]">{mp.marketplace}</span>
                      <span className="text-xs font-bold text-[hsl(60,30%,96%)]">${(mp.last_sold_price || 0).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <SaleBadge rec={selectedCollectionCard.pricing?.sale_recommendation || 'HOLD'} />
            <button
              onClick={() => { setCurrentScanResult(selectedCollectionCard); setSelectedCollectionCard(null); setActiveTab('scan'); setActiveView('report'); }}
              className="w-full bg-[hsl(232,16%,18%)] text-[hsl(60,30%,96%)] py-3 rounded-[0.875rem] border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors text-sm font-semibold flex items-center justify-center gap-2"
            >
              <HiEye className="w-4 h-4" /> View Full Report
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full overflow-y-auto pb-32">
        <div className="px-4 pt-4 pb-2">
          <h2 className="text-xl font-bold text-[hsl(60,30%,96%)]">Collection</h2>
        </div>

        {/* Portfolio Summary */}
        <div className="px-4 mb-4">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-5 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            {portfolioLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-40" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-32" />
              </div>
            ) : (
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-3xl font-bold text-[hsl(60,30%,96%)]">
                    ${(portfolioData?.total_portfolio_value || collection.reduce((s, c) => s + (c.pricing?.fair_market_value || 0), 0)).toLocaleString()}
                  </p>
                  <p className="text-sm text-[hsl(228,10%,62%)] mt-1">{portfolioData?.total_cards || collection.length} cards</p>
                </div>
                <div className="text-right">
                  {portfolioData?.value_change_percentage !== undefined && (
                    <TrendBadge direction={portfolioData.value_change_percentage >= 0 ? 'up' : 'down'} percentage={portfolioData.value_change_percentage} />
                  )}
                  <p className="text-xs text-[hsl(228,10%,62%)] mt-1">30-day change</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Portfolio Chart */}
        {Array.isArray(portfolioData?.portfolio_history) && portfolioData!.portfolio_history.length > 1 && (
          <div className="px-4 mb-4">
            <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
              <p className="text-sm font-bold text-[hsl(60,30%,96%)] mb-3">Portfolio Value Over Time</p>
              <MiniChart
                data={portfolioData!.portfolio_history.map(p => p.value)}
                width={320}
                height={80}
                color="hsl(265,89%,72%)"
                fill
              />
            </div>
          </div>
        )}

        {/* Sale Alerts */}
        {Array.isArray(portfolioData?.sale_alerts) && portfolioData!.sale_alerts.length > 0 && (
          <div className="px-4 mb-4">
            <h3 className="text-sm font-bold text-[hsl(60,30%,96%)] mb-2 flex items-center gap-2">
              <HiBolt className="w-4 h-4 text-[hsl(135,94%,60%)]" /> Sale Alerts
            </h3>
            <div className="space-y-2">
              {portfolioData!.sale_alerts.map((alert, i) => (
                <div key={i} className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-3 border border-[hsl(135,94%,60%)]/30 shadow-lg shadow-black/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-bold text-[hsl(60,30%,96%)]">{alert.card_name}</span>
                    <span className="text-sm font-bold text-[hsl(135,94%,60%)]">${(alert.current_value || 0).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-[hsl(228,10%,62%)]">{alert.reason}</p>
                  <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    alert.urgency?.toLowerCase() === 'urgent' ? 'bg-[hsl(0,100%,62%)]/15 text-[hsl(0,100%,62%)]' :
                    alert.urgency?.toLowerCase() === 'moderate' ? 'bg-[hsl(31,100%,65%)]/15 text-[hsl(31,100%,65%)]' :
                    'bg-[hsl(191,97%,70%)]/15 text-[hsl(191,97%,70%)]'
                  }`}>{alert.urgency}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filters */}
        {collection.length > 0 && (
          <div className="px-4 mb-3">
            <div className="flex items-center gap-2 mb-2">
              <HiFunnel className="w-4 h-4 text-[hsl(228,10%,62%)]" />
              <div className="flex gap-1.5 overflow-x-auto">
                {['All', 'Pokemon', 'MTG', 'Yu-Gi-Oh', 'Sports'].map(f => (
                  <button
                    key={f}
                    onClick={() => setCollectionFilter(f)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      collectionFilter === f
                        ? 'bg-[hsl(265,89%,72%)] text-white'
                        : 'bg-[hsl(232,16%,24%)] text-[hsl(228,10%,62%)] hover:text-[hsl(60,30%,96%)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <HiBarsArrowDown className="w-4 h-4 text-[hsl(228,10%,62%)]" />
              <select
                value={collectionSort}
                onChange={e => setCollectionSort(e.target.value)}
                className="bg-[hsl(232,16%,24%)] text-[hsl(60,30%,96%)] text-xs rounded-lg px-3 py-1.5 border border-[hsl(232,16%,28%)] outline-none"
              >
                <option value="value">Value: High to Low</option>
                <option value="grade">Grade: High to Low</option>
                <option value="recent">Recently Scanned</option>
              </select>
            </div>
          </div>
        )}

        {/* Card Grid */}
        {collection.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-4 py-12">
            <div className="w-20 h-20 bg-[hsl(232,16%,18%)] rounded-[0.875rem] flex items-center justify-center mb-4 border border-[hsl(232,16%,28%)]">
              <BiLayer className="w-10 h-10 text-[hsl(228,10%,62%)]" />
            </div>
            <p className="text-[hsl(60,30%,96%)] font-bold text-lg mb-1">No Cards Yet</p>
            <p className="text-[hsl(228,10%,62%)] text-sm text-center mb-4">Scan your first card to start building your collection</p>
            <button
              onClick={() => { setActiveTab('scan'); setActiveView('main'); }}
              className="bg-[hsl(265,89%,72%)] text-white px-6 py-3 rounded-[0.875rem] font-semibold text-sm flex items-center gap-2"
            >
              <HiCamera className="w-5 h-5" /> Start Scanning
            </button>
          </div>
        ) : (
          <div className="px-4 grid grid-cols-2 gap-3 pb-4">
            {filteredCollection.map((card, i) => (
              <button
                key={i}
                onClick={() => setSelectedCollectionCard(card)}
                className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-3 border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors shadow-lg shadow-black/20 text-left"
              >
                <div className="w-full h-20 bg-[hsl(232,16%,24%)] rounded-lg mb-2 flex items-center justify-center">
                  <BiLayer className="w-8 h-8 text-[hsl(228,10%,62%)]" />
                </div>
                <p className="text-xs text-[hsl(60,30%,96%)] font-semibold truncate">{card.card_identity?.card_name || 'Card'}</p>
                <p className="text-[10px] text-[hsl(228,10%,62%)] truncate">{card.card_identity?.set_name}</p>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs font-bold text-[hsl(135,94%,60%)]">${(card.pricing?.fair_market_value || 0).toLocaleString()}</span>
                  <span className="text-[10px] font-bold text-[hsl(265,89%,72%)]">{card.grading?.overall_grade || '-'}</span>
                </div>
                <div className="mt-1">
                  <TrendBadge direction={card.pricing?.trend_direction || 'stable'} percentage={card.pricing?.trend_percentage || 0} />
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Refresh button */}
        <div className="px-4 pb-4">
          <button
            onClick={loadPortfolio}
            disabled={portfolioLoading}
            className="w-full bg-[hsl(232,16%,18%)] text-[hsl(60,30%,96%)] py-3 rounded-[0.875rem] border border-[hsl(232,16%,28%)] hover:border-[hsl(265,89%,72%)] transition-colors text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <HiArrowPath className={`w-4 h-4 ${portfolioLoading ? 'animate-spin' : ''}`} />
            {portfolioLoading ? 'Refreshing...' : 'Refresh Portfolio'}
          </button>
        </div>
      </div>
    );
  };

  // ──────────────────────────────────
  // RENDER: MARKET SCREEN
  // ──────────────────────────────────
  const renderMarketScreen = () => (
    <div className="flex flex-col h-full overflow-y-auto pb-32">
      <div className="px-4 pt-4 pb-2">
        <h2 className="text-xl font-bold text-[hsl(60,30%,96%)]">Market</h2>
      </div>

      {/* Category Tabs */}
      <div className="px-4 mb-4">
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {MARKET_CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setMarketCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                marketCategory === cat
                  ? 'bg-[hsl(265,89%,72%)] text-white'
                  : 'bg-[hsl(232,16%,24%)] text-[hsl(228,10%,62%)] hover:text-[hsl(60,30%,96%)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Top Movers */}
      {topMovers.length > 0 && (
        <div className="px-4 mb-4">
          <h3 className="text-sm font-bold text-[hsl(60,30%,96%)] mb-2 flex items-center gap-2">
            <HiArrowTrendingUp className="w-4 h-4 text-[hsl(135,94%,60%)]" />
            Top Movers
          </h3>
          <div className="space-y-2">
            {topMovers.map((item, i) => (
              <div key={i} className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-3 border border-[hsl(232,16%,28%)] shadow-lg shadow-black/20 flex items-center gap-3">
                <div className="w-10 h-10 bg-[hsl(232,16%,24%)] rounded-lg flex items-center justify-center flex-shrink-0">
                  <BiLayer className="w-5 h-5 text-[hsl(228,10%,62%)]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[hsl(60,30%,96%)] font-semibold truncate">{item.card_name}</p>
                  <p className="text-[10px] text-[hsl(228,10%,62%)]">{item.category}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-bold text-[hsl(60,30%,96%)]">${item.price.toLocaleString()}</p>
                  <TrendBadge direction={item.trend} percentage={item.change} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Biggest Drops */}
      {biggestDrops.length > 0 && (
        <div className="px-4 mb-4">
          <h3 className="text-sm font-bold text-[hsl(60,30%,96%)] mb-2 flex items-center gap-2">
            <HiArrowTrendingDown className="w-4 h-4 text-[hsl(326,100%,68%)]" />
            Biggest Drops
          </h3>
          <div className="space-y-2">
            {biggestDrops.map((item, i) => (
              <div key={i} className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-3 border border-[hsl(232,16%,28%)] shadow-lg shadow-black/20 flex items-center gap-3">
                <div className="w-10 h-10 bg-[hsl(232,16%,24%)] rounded-lg flex items-center justify-center flex-shrink-0">
                  <BiLayer className="w-5 h-5 text-[hsl(228,10%,62%)]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[hsl(60,30%,96%)] font-semibold truncate">{item.card_name}</p>
                  <p className="text-[10px] text-[hsl(228,10%,62%)]">{item.category}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-bold text-[hsl(60,30%,96%)]">${item.price.toLocaleString()}</p>
                  <TrendBadge direction={item.trend} percentage={item.change} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Most Scanned */}
      <div className="px-4 mb-4">
        <h3 className="text-sm font-bold text-[hsl(60,30%,96%)] mb-2 flex items-center gap-2">
          <HiMagnifyingGlass className="w-4 h-4 text-[hsl(191,97%,70%)]" />
          Most Scanned
        </h3>
        {scanHistory.length > 0 ? (
          <div className="space-y-2">
            {scanHistory.slice(0, 5).map((scan, i) => (
              <div
                key={i}
                onClick={() => { setCurrentScanResult(scan); setActiveTab('scan'); setActiveView('report'); }}
                className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-3 border border-[hsl(232,16%,28%)] shadow-lg shadow-black/20 flex items-center gap-3 cursor-pointer hover:border-[hsl(265,89%,72%)] transition-colors"
              >
                <div className="w-10 h-10 bg-[hsl(232,16%,24%)] rounded-lg flex items-center justify-center flex-shrink-0">
                  <BiLayer className="w-5 h-5 text-[hsl(228,10%,62%)]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[hsl(60,30%,96%)] font-semibold truncate">{scan.card_identity?.card_name}</p>
                  <p className="text-[10px] text-[hsl(228,10%,62%)]">{scan.card_identity?.category}</p>
                </div>
                <p className="text-sm font-bold text-[hsl(135,94%,60%)]">${(scan.pricing?.fair_market_value || 0).toLocaleString()}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[hsl(228,10%,62%)] py-4 text-center">No scans yet. Scan some cards to see trending data.</p>
        )}
      </div>
    </div>
  );

  // ──────────────────────────────────
  // RENDER: PROFILE SCREEN
  // ──────────────────────────────────
  const renderProfileScreen = () => {
    const totalValue = collection.reduce((s, c) => s + (c.pricing?.fair_market_value || 0), 0);
    return (
      <div className="flex flex-col h-full overflow-y-auto pb-32">
        <div className="px-4 pt-4 pb-2">
          <h2 className="text-xl font-bold text-[hsl(60,30%,96%)]">Profile</h2>
        </div>

        {/* Stats */}
        <div className="px-4 mb-4">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-5 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-2xl font-bold text-[hsl(265,89%,72%)]">{scanHistory.length}</p>
                <p className="text-[10px] text-[hsl(228,10%,62%)] uppercase tracking-wider mt-1">Total Scans</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-[hsl(135,94%,60%)]">{collection.length}</p>
                <p className="text-[10px] text-[hsl(228,10%,62%)] uppercase tracking-wider mt-1">Collection</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-[hsl(60,30%,96%)]">${totalValue.toLocaleString()}</p>
                <p className="text-[10px] text-[hsl(228,10%,62%)] uppercase tracking-wider mt-1">Value</p>
              </div>
            </div>
          </div>
        </div>

        {/* Settings */}
        <div className="px-4 mb-4">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <h3 className="text-sm font-bold text-[hsl(60,30%,96%)] mb-3">Settings</h3>
            <div className="space-y-4">
              <div>
                <label className="text-xs text-[hsl(228,10%,62%)] block mb-1.5">Default Card Category</label>
                <select
                  value={defaultCategory}
                  onChange={e => { setDefaultCategory(e.target.value); saveToStorage('cardvault_default_category', e.target.value); }}
                  className="w-full bg-[hsl(232,16%,32%)] text-[hsl(60,30%,96%)] text-sm rounded-[0.625rem] px-3 py-2.5 border border-[hsl(232,16%,28%)] outline-none focus:border-[hsl(265,89%,72%)] transition-colors"
                >
                  {['All', 'Pokemon', 'MTG', 'Yu-Gi-Oh', 'Baseball', 'Basketball', 'Football', 'Soccer'].map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Scan History */}
        <div className="px-4 mb-4">
          <div className="bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4 border border-[hsl(232,16%,28%)] shadow-xl shadow-black/30">
            <h3 className="text-sm font-bold text-[hsl(60,30%,96%)] mb-3">Scan History</h3>
            {scanHistory.length === 0 ? (
              <p className="text-sm text-[hsl(228,10%,62%)] py-4 text-center">No scans yet</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {scanHistory.map((scan, i) => (
                  <div
                    key={i}
                    onClick={() => { setCurrentScanResult(scan); setActiveTab('scan'); setActiveView('report'); }}
                    className="flex items-center gap-3 py-2 px-3 bg-[hsl(232,16%,24%)] rounded-lg cursor-pointer hover:bg-[hsl(232,16%,28%)] transition-colors"
                  >
                    <BiLayer className="w-5 h-5 text-[hsl(228,10%,62%)] flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-[hsl(60,30%,96%)] font-medium truncate">{scan.card_identity?.card_name || 'Card'}</p>
                      <p className="text-[10px] text-[hsl(228,10%,62%)]">
                        {scan.scanned_at ? new Date(scan.scanned_at).toLocaleDateString() : ''}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[hsl(135,94%,60%)]">${(scan.pricing?.fair_market_value || 0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Clear Data */}
        <div className="px-4 mb-4">
          <button
            onClick={() => {
              if (confirm('Clear all data? This cannot be undone.')) {
                setCollection([]);
                setScanHistory([]);
                setRecentScans([]);
                setPortfolioData(null);
                saveToStorage('cardvault_collection', []);
                saveToStorage('cardvault_scan_history', []);
                saveToStorage('cardvault_recent_scans', []);
              }
            }}
            className="w-full bg-[hsl(0,100%,62%)]/10 text-[hsl(0,100%,62%)] py-3 rounded-[0.875rem] border border-[hsl(0,100%,62%)]/30 text-sm font-semibold hover:bg-[hsl(0,100%,62%)]/20 transition-colors"
          >
            Clear All Data
          </button>
        </div>
      </div>
    );
  };

  // ──────────────────────────────────
  // MAIN RENDER
  // ──────────────────────────────────
  return (
    <div className="min-h-screen bg-[hsl(231,18%,14%)] text-[hsl(60,30%,96%)] font-sans flex flex-col" style={{ letterSpacing: '-0.01em', lineHeight: '1.5' }}>
      {/* Scan Loading Overlay */}
      {scanning && <ScanLoading stage={scanStage} />}

      {/* Header */}
      <header className="sticky top-0 z-40 bg-[hsl(231,18%,12%)] border-b border-[hsl(232,16%,22%)] px-4 py-3 flex items-center justify-between backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-[hsl(265,89%,72%)] rounded-lg flex items-center justify-center shadow-lg shadow-[hsl(265,89%,72%)]/20">
            <BiTargetLock className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[hsl(60,30%,96%)] leading-none">CardVault AI</h1>
            <p className="text-[10px] text-[hsl(228,10%,62%)] leading-none mt-0.5">Scan - ID - Price - Done</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="bg-[hsl(265,89%,72%)]/15 text-[hsl(265,89%,72%)] px-2.5 py-1 rounded-full text-[10px] font-bold">
            {scanHistory.length} scans
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden">
        <div className="h-full">
          {activeTab === 'scan' && activeView === 'report' ? renderReportScreen() :
           activeTab === 'scan' ? renderScanScreen() :
           activeTab === 'collection' ? renderCollectionScreen() :
           activeTab === 'market' ? renderMarketScreen() :
           activeTab === 'profile' ? renderProfileScreen() : null}
        </div>
      </main>

      {/* Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[hsl(231,18%,12%)] border-t border-[hsl(232,16%,22%)] px-2 pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-around py-2">
          {[
            { id: 'scan' as TabType, icon: HiCamera, label: 'Scan' },
            { id: 'collection' as TabType, icon: HiSquares2X2, label: 'Collection' },
            { id: 'market' as TabType, icon: HiChartBar, label: 'Market' },
            { id: 'profile' as TabType, icon: HiUser, label: 'Profile' },
          ].map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setActiveView('main'); setSelectedCollectionCard(null); }}
                className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors ${
                  isActive ? 'text-[hsl(265,89%,72%)]' : 'text-[hsl(228,10%,62%)] hover:text-[hsl(60,30%,96%)]'
                }`}
              >
                <tab.icon className={`w-5 h-5 ${isActive ? 'text-[hsl(265,89%,72%)]' : ''}`} />
                <span className={`text-[10px] font-semibold ${isActive ? 'text-[hsl(265,89%,72%)]' : ''}`}>{tab.label}</span>
                {isActive && <div className="w-4 h-0.5 bg-[hsl(265,89%,72%)] rounded-full mt-0.5" />}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating Scan Button (visible on non-scan tabs) */}
      {activeTab !== 'scan' && (
        <button
          onClick={() => { setActiveTab('scan'); setActiveView('main'); }}
          className="fixed bottom-20 right-4 z-50 w-14 h-14 bg-[hsl(265,89%,72%)] rounded-full flex items-center justify-center shadow-xl shadow-[hsl(265,89%,72%)]/30 hover:shadow-[hsl(265,89%,72%)]/40 transition-all active:scale-95"
        >
          <HiCamera className="w-6 h-6 text-white" />
        </button>
      )}

      {/* Global CSS for animations */}
      <style jsx global>{`
        @keyframes pulse {
          0%, 100% { opacity: 0.6; }
          50% { opacity: 1; }
        }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: hsl(232,16%,28%); border-radius: 4px; }
        ::-webkit-scrollbar-thumb:hover { background: hsl(232,16%,38%); }
        * { scrollbar-width: thin; scrollbar-color: hsl(232,16%,28%) transparent; }
      `}</style>
    </div>
  );
}

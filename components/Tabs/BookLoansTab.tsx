import React, { useState, useCallback } from 'react';
import { Book, BookLoan, BookLoanStatus, Person, PersonType, User, Campus, UserLevel, Setor } from '../../types';
import { StorageService } from '../../services/storage';
import { Search, History, CheckCircle, X, Loader2, ArrowRight, User as UserIcon, Book as BookIcon, Calendar, Clock, Undo2, Plus, FileText, ChevronDown, ChevronRight, CheckSquare } from 'lucide-react';
import { Modal } from '../ui/Modal';

interface Props {
    loans: BookLoan[];
    books: Book[];
    onUpdate: () => void;
    user: User;
    campuses: Campus[];
    setores: Setor[];
    adminGlobalCampusId?: string | null;
    adminGlobalSetorId?: string | null;
}

// ── Datas de devolução ───────────────────────────────────────────────────────
const parseTimestamp = (value?: string | null): number | null => {
    if (!value) return null;
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? null : time;
};

/**
 * Timestamp efetivo da devolução do empréstimo.
 * Considera a data de devolução do empréstimo, a data dos livros devolvidos e,
 * para registros antigos sem esses campos, o timestamp da ação de devolução.
 */
const getLoanReturnTimestamp = (loan: BookLoan): number | null => {
    const candidates: number[] = [];

    const add = (value?: string | null) => {
        const time = parseTimestamp(value);
        if (time !== null) candidates.push(time);
    };

    add(loan.returnDate);
    loan.books.forEach(book => {
        if (book.status === 'Devolvido') add(book.returnDate);
    });

    if (candidates.length === 0 && loan.history) {
        loan.history.forEach(entry => {
            if (entry.action?.toLowerCase().includes('devolu')) add(entry.timestamp);
        });
    }

    return candidates.length > 0 ? Math.max(...candidates) : null;
};

// Usado apenas para ordenação: devoluções sem data vão para o final.
const getLoanReturnSortTime = (loan: BookLoan): number => getLoanReturnTimestamp(loan) ?? 0;

const formatDate = (time: number | null): string =>
    time !== null ? new Date(time).toLocaleDateString('pt-BR') : '—';

const formatTime = (time: number | null): string =>
    time !== null ? new Date(time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';

/** Chave composta para identificar um livro dentro de um empréstimo. */
const bookDeleteKey = (loanId: string, bookId: string) => `${loanId}::${bookId}`;
// ─────────────────────────────────────────────────────────────────────────────

// ── SelectionCheckbox ────────────────────────────────────────────────────────
// Checkbox controlado com suporte ao estado "indeterminado" (parte dos livros marcada).
const SelectionCheckbox: React.FC<{
    checked: boolean;
    indeterminate?: boolean;
    onChange: () => void;
    title?: string;
    accent?: 'green' | 'orange';
}> = ({ checked, indeterminate = false, onChange, title, accent = 'green' }) => {
    const ref = React.useRef<HTMLInputElement>(null);

    React.useEffect(() => {
        if (ref.current) ref.current.indeterminate = indeterminate;
    }, [indeterminate]);

    return (
        <input
            ref={ref}
            type="checkbox"
            checked={checked}
            onChange={onChange}
            onClick={e => e.stopPropagation()}
            title={title}
            className={`w-[18px] h-[18px] rounded border-gray-300 cursor-pointer shrink-0 transition-transform hover:scale-110 ${accent === 'orange' ? 'accent-orange-500' : 'accent-ifrn-green'}`}
        />
    );
};

// ── LoanRow ──────────────────────────────────────────────────────────────────
interface LoanRowProps {
    loan: BookLoan;
    onViewDetail: () => void;
    onReturn: () => void;
    onDelete?: () => void;
    onDeleteBook?: (book: BookLoan['books'][number]) => void;
    canDelete?: boolean;
    /** Permite excluir também livros já devolvidos (apenas Administrador). */
    canDeleteReturned?: boolean;
    /** Exibe estado "Excluindo..." enquanto o empréstimo está sendo excluído. */
    isDeletingLoan?: boolean;
    /** Chaves (`loanId::bookId`) de livros com exclusão em andamento. */
    deletingBookKeys?: Set<string>;
    setores: Setor[];
    /** Quando definido, exibe checkboxes para selecionar o empréstimo/livros para devolução em lote. */
    selectable?: boolean;
    selectedBookIds?: Set<string>;
    onToggleLoan?: () => void;
    onToggleBook?: (bookId: string) => void;
    isPinned?: boolean;
}

const LoanRow: React.FC<LoanRowProps> = ({
    loan,
    onViewDetail,
    onReturn,
    onDelete,
    onDeleteBook,
    canDelete,
    canDeleteReturned = false,
    isDeletingLoan = false,
    deletingBookKeys,
    setores,
    selectable = false,
    selectedBookIds,
    onToggleLoan,
    onToggleBook,
    isPinned = false,
}) => {
    const [expanded, setExpanded] = useState(false);
    const activeBooks = loan.books.filter(b => b.status === 'Ativo');
    const returnedBooks = loan.books.filter(b => b.status === 'Devolvido');
    const isReturned = loan.status === BookLoanStatus.RETURNED;
    const selectedCount = activeBooks.filter(b => selectedBookIds?.has(b.id)).length;
    const allSelected = activeBooks.length > 0 && selectedCount === activeBooks.length;
    const someSelected = selectedCount > 0 && !allSelected;
    // No histórico (empréstimos devolvidos), exibe a data/hora da devolução.
    const displayTime = isReturned ? getLoanReturnTimestamp(loan) : parseTimestamp(loan.loanDate);
    const loanBookDeletePrefix = `${loan.id}::`;
    const isDeletingAnyBook = !!deletingBookKeys && Array.from(deletingBookKeys).some(key => key.startsWith(loanBookDeletePrefix));

    return (
        <div className={`relative transition-colors ${isReturned ? 'bg-white' : selectedCount > 0 ? 'bg-emerald-50/40 hover:bg-emerald-50/70' : 'bg-white hover:bg-gray-50/70'}`}>
            {/* Main Row */}
            <div
                aria-busy={isDeletingLoan}
                className={`grid grid-cols-[18px_16px_minmax(0,1fr)_auto] gap-x-2 gap-y-2 items-center px-3 py-3 md:grid-cols-[24px_32px_1fr_80px_60px_184px] md:gap-x-3 md:gap-y-0 md:px-4 lg:grid-cols-[24px_32px_1fr_80px_60px_100px_100px_184px] ${isDeletingLoan ? 'bg-red-50/30 cursor-wait' : `cursor-pointer ${selectedCount > 0 ? 'border-l-4 border-l-emerald-500' : 'border-l-4 border-l-transparent'}`}`}
                onClick={() => {
                    if (isDeletingLoan) return;
                    setExpanded(prev => !prev);
                }}
            >
                {/* Selection checkbox */}
                <div className="flex items-center justify-center">
                    {selectable && !isReturned && (
                        <SelectionCheckbox
                            checked={allSelected}
                            indeterminate={someSelected}
                            onChange={() => onToggleLoan?.()}
                            title={allSelected ? 'Desmarcar este empréstimo' : 'Selecionar este empréstimo para devolução em lote'}
                        />
                    )}
                </div>

                {/* Expand chevron */}
                <span className="text-gray-400 flex items-center justify-center md:w-5">
                    {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </span>

                {/* Student info */}
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-semibold text-gray-800 text-sm break-words md:truncate">{loan.personName}</p>
                        {isPinned && !isReturned && (
                            <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                                <CheckSquare size={10} /> Na devolução
                            </span>
                        )}
                        {isReturned && (
                            <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full border border-emerald-100">
                                <CheckCircle size={10} /> Devolvido
                            </span>
                        )}
                    </div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase break-words">{loan.personMatricula || 'Matrícula não informada'}</p>
                    {/* Data/hora visível no celular (no desktop fica na coluna de data) */}
                    <p className="md:hidden text-[10px] text-gray-500 font-medium mt-0.5">
                        {isReturned ? 'Devolvido em ' : 'Empréstimo: '}
                        {formatDate(displayTime)}
                        {displayTime !== null ? ` às ${formatTime(displayTime)}` : ''}
                    </p>
                </div>

                {/* Date */}
                <div className="hidden md:flex flex-col items-end text-right">
                    <span className="text-xs text-gray-600 font-medium">{formatDate(displayTime)}</span>
                    <span className="text-[10px] text-gray-400">{formatTime(displayTime)}</span>
                </div>

                {/* Book count badge */}
                <div className="flex items-center justify-end gap-1.5 md:justify-start">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black border ${isReturned ? 'bg-gray-50 text-gray-500 border-gray-100' : 'bg-blue-50 text-blue-700 border-blue-100'}`}>
                        <BookIcon size={12} />
                        {loan.books.length}
                        {!isReturned && activeBooks.length < loan.books.length && (
                            <span className="text-emerald-600">/{returnedBooks.length}✓</span>
                        )}
                    </span>
                </div>

                {/* Operator */}
                <div className="hidden lg:block text-right">
                    <p className="text-[10px] text-gray-400 font-medium truncate max-w-[120px]">{loan.loanedBy}</p>
                </div>

                {/* Setor */}
                <div className="hidden lg:block text-xs text-gray-500">
                    {loan.setor_id ? (setores.find(s => s.id === loan.setor_id)?.name || '---') : '---'}
                </div>

                {/* Actions — no celular ocupa uma linha própria abaixo do nome */}
                <div
                    className="col-span-4 flex items-center justify-end gap-1.5 md:col-span-1 md:col-start-6 md:row-start-1 md:gap-2 lg:col-start-8"
                    onClick={e => e.stopPropagation()}
                >
                    {isDeletingLoan ? (
                        <span
                            role="status"
                            aria-live="polite"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-600 border border-red-100 text-xs font-bold whitespace-nowrap"
                        >
                            <Loader2 className="animate-spin shrink-0" size={14} /> Excluindo...
                        </span>
                    ) : (
                        <>
                            {!isReturned && (
                                <button
                                    type="button"
                                    onClick={onReturn}
                                    disabled={isDeletingAnyBook}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-lg text-xs font-bold transition-all shadow-sm whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <Undo2 size={13} /> Devolver
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onViewDetail}
                                className="p-2 md:p-1.5 text-gray-400 hover:text-ifrn-green hover:bg-gray-100 rounded-lg transition-colors"
                                title="Ver detalhes completos"
                            >
                                <FileText size={16} />
                            </button>
                            {canDelete && onDelete && (
                                <button
                                    type="button"
                                    onClick={onDelete}
                                    disabled={isDeletingAnyBook}
                                    className="p-2 md:p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                    title={isDeletingAnyBook ? 'Aguarde a exclusão do livro em andamento' : 'Excluir empréstimo'}
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Expanded book list */}
            {expanded && (
                <div className="px-3 pb-4 pt-2 md:px-12 md:pb-4 md:pt-1 bg-gray-50/50 border-t border-gray-100">
                    {loan.observation && (
                        <p className="text-[11px] italic text-gray-500 mb-3 px-1">
                            <span className="font-bold not-italic text-gray-400 uppercase text-[9px] tracking-widest mr-1">Obs:</span>
                            "{loan.observation}"
                        </p>
                    )}
                    {selectable && activeBooks.length > 0 && (
                        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600 mb-2 px-1">
                            <CheckSquare size={12} /> Marque os livros que deseja devolver em lote
                        </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {loan.books.map(book => {
                            const isMP = book.code?.endsWith('MP');
                            const isBookReturned = book.status === 'Devolvido';
                            const isBookSelected = !!selectedBookIds?.has(book.id);
                            const isDeletingBook = !!deletingBookKeys?.has(bookDeleteKey(loan.id, book.id));
                            const isAnotherBookDeleting = isDeletingAnyBook && !isDeletingBook;
                            return (
                                <div
                                    key={book.id}
                                    aria-busy={isDeletingBook}
                                    className={`flex items-center gap-3 px-3 py-2 rounded-lg border text-xs transition-colors
                                        ${isDeletingBook ? 'bg-red-50/70 border-red-200' : isBookReturned ? 'bg-emerald-50/50 border-emerald-100 opacity-80' : isBookSelected ? 'bg-emerald-50 border-emerald-300' : isMP ? 'bg-orange-50 border-orange-100' : 'bg-white border-gray-100'}`}
                                >
                                    {selectable && !isBookReturned && (
                                        <SelectionCheckbox
                                            checked={isBookSelected}
                                            onChange={() => onToggleBook?.(book.id)}
                                            accent={isMP ? 'orange' : 'green'}
                                            title={isBookSelected ? 'Desmarcar este livro' : 'Selecionar apenas este livro para devolução'}
                                        />
                                    )}
                                    <BookIcon size={14} className={isBookReturned ? 'text-emerald-500' : isMP ? 'text-orange-500' : 'text-blue-500'} />
                                    <div className="min-w-0 flex-1">
                                        <div className={`font-bold break-words leading-snug ${isBookReturned ? 'line-through text-gray-400' : isMP ? 'text-orange-900' : 'text-gray-700'}`}>
                                            {book.title}
                                            {isMP && <span className="ml-1 text-[8px] bg-orange-200 text-orange-900 px-1 py-0.5 rounded font-black uppercase tracking-tighter align-middle">MP</span>}
                                        </div>
                                        <div className="text-[10px] text-gray-400">
                                            {book.code || 'S/C'} {book.series ? `• ${book.series}` : ''}
                                        </div>
                                    </div>
                                    {isBookReturned && <CheckCircle size={14} className="text-emerald-500 shrink-0" />}
                                    {isDeletingBook ? (
                                        <span
                                            role="status"
                                            aria-live="polite"
                                            className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 shrink-0"
                                        >
                                            <Loader2 className="animate-spin shrink-0" size={12} /> Excluindo...
                                        </span>
                                    ) : !isDeletingLoan && canDelete && onDeleteBook && (canDeleteReturned || book.status !== 'Devolvido') && (
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onDeleteBook(book);
                                            }}
                                            disabled={isAnotherBookDeleting}
                                            className="p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                                            title={isAnotherBookDeleting ? 'Aguarde a exclusão do livro em andamento' : 'Excluir este livro do empréstimo'}
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};
// ── StudentLoanGroup (history grouping) ─────────────────────────────────────
interface StudentLoanGroupProps {
    loans: BookLoan[];
    onViewDetail: (loan: BookLoan) => void;
    onReturn: (loan: BookLoan) => void;
    onDelete?: (loan: BookLoan) => void;
    onDeleteBook?: (loan: BookLoan, book: BookLoan['books'][number]) => void;
    canDelete?: boolean;
    canDeleteReturned?: boolean;
    /** IDs de empréstimos com exclusão em andamento. */
    deletingLoanIds?: Set<string>;
    /** Chaves (`loanId::bookId`) de livros com exclusão em andamento. */
    deletingBookKeys?: Set<string>;
    setores: Setor[];
}

const StudentLoanGroup: React.FC<StudentLoanGroupProps> = ({ loans, onViewDetail, onReturn, onDelete, onDeleteBook, canDelete, canDeleteReturned = false, deletingLoanIds, deletingBookKeys, setores }) => {
    const [expanded, setExpanded] = useState(false);
    const first = loans[0];
    const totalBooks = loans.reduce((acc, l) => acc + l.books.length, 0);
    const allReturned = loans.every(l => l.status === BookLoanStatus.RETURNED);
    const returnTimes = loans
        .map(l => getLoanReturnTimestamp(l))
        .filter((t): t is number => t !== null);
    const latestTime = returnTimes.length > 0 ? Math.max(...returnTimes) : null;
    const earliestTime = returnTimes.length > 0 ? Math.min(...returnTimes) : null;
    const latest = latestTime !== null ? new Date(latestTime) : null;
    const earliest = earliestTime !== null ? new Date(earliestTime) : null;
    const sameDay = !!latest && !!earliest && latest.toDateString() === earliest.toDateString();

    return (
        <div className="transition-colors">
            {/* Group Header */}
            <div
                className="grid grid-cols-[18px_16px_minmax(0,1fr)_auto] gap-x-2 gap-y-1 items-center px-3 py-3 md:grid-cols-[24px_32px_1fr_80px_60px_184px] md:gap-x-3 md:gap-y-0 md:px-4 lg:grid-cols-[24px_32px_1fr_80px_60px_100px_100px_184px] cursor-pointer hover:bg-gray-50/70"
                onClick={() => setExpanded(prev => !prev)}
            >
                <span className="w-[18px] md:w-6" />

                <span className="text-gray-400 flex items-center justify-center md:w-5">
                    {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </span>

                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-semibold text-gray-800 text-sm break-words md:truncate">{first.personName}</p>
                        {allReturned && (
                            <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full border border-emerald-100">
                                <CheckCircle size={10} /> Devolvido
                            </span>
                        )}
                        {loans.length > 1 && (
                            <span className="shrink-0 text-[9px] font-black uppercase tracking-wider bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full border border-gray-200">
                                {loans.length} empréstimos
                            </span>
                        )}
                    </div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase break-words">{first.personMatricula || 'Matrícula não informada'}</p>
                    {/* Data/hora de devolução visível no celular */}
                    <p className="md:hidden text-[10px] text-gray-500 font-medium mt-0.5">
                        {latest && earliest
                            ? sameDay
                                ? `Devolvido em ${latest.toLocaleDateString('pt-BR')} às ${latest.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                                : `Devoluções: ${earliest.toLocaleDateString('pt-BR')} – ${latest.toLocaleDateString('pt-BR')}`
                            : 'Sem data de devolução'}
                    </p>
                </div>

                {/* Date range (devoluções) */}
                <div className="hidden md:flex flex-col items-end text-right">
                    <span className="text-xs text-gray-600 font-medium">
                        {latest && earliest
                            ? sameDay
                                ? latest.toLocaleDateString('pt-BR')
                                : `${earliest.toLocaleDateString('pt-BR')} – ${latest.toLocaleDateString('pt-BR')}`
                            : '—'}
                    </span>
                    {latest && (
                        <span className="text-[10px] text-gray-400">{latest.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    )}
                </div>

                {/* Total book count */}
                <div className="flex items-center justify-end gap-1.5 md:justify-start">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black border bg-gray-50 text-gray-500 border-gray-100">
                        <BookIcon size={12} />{totalBooks}
                    </span>
                </div>

                {/* Operator */}
                <div className="hidden lg:block text-right">
                    <p className="text-[10px] text-gray-400 font-medium truncate max-w-[120px]">{first.loanedBy}</p>
                </div>

                {/* Setor */}
                <div className="hidden lg:block text-xs text-gray-500">
                    {first.setor_id ? (setores.find(s => s.id === first.setor_id)?.name || '---') : '---'}
                </div>

                {/* Actions placeholder */}
                <div className="hidden md:block md:w-[60px]" />
            </div>

            {/* Sub-loans */}
            {expanded && (
                <div className="border-t border-gray-100 bg-gray-50/40 md:pl-8">
                    {loans.map(loan => (
                        <div key={loan.id} className="border-b border-gray-100 last:border-b-0">
                            <LoanRow
                                loan={loan}
                                onViewDetail={() => onViewDetail(loan)}
                                onReturn={() => onReturn(loan)}
                                onDelete={canDelete && onDelete ? () => onDelete(loan) : undefined}
                                onDeleteBook={canDelete && onDeleteBook ? (book) => onDeleteBook(loan, book) : undefined}
                                canDelete={canDelete}
                                canDeleteReturned={canDeleteReturned}
                                isDeletingLoan={deletingLoanIds?.has(loan.id) ?? false}
                                deletingBookKeys={deletingBookKeys}
                                setores={setores}
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
// ─────────────────────────────────────────────────────────────────────────────


export const BookLoansTab: React.FC<Props> = ({ loans, books, onUpdate, user, campuses, setores, adminGlobalCampusId, adminGlobalSetorId }) => {
    const [activeSubTab, setActiveSubTab] = useState<'current' | 'history'>('current');
    const [showLoanModal, setShowLoanModal] = useState(false);
    const [showPartialReturnModal, setShowPartialReturnModal] = useState(false);
    const [selectedLoanForReturn, setSelectedLoanForReturn] = useState<BookLoan | null>(null);
    const [returnSelectedBookIds, setReturnSelectedBookIds] = useState<Set<string>>(new Set());
    const [isLoading, setIsLoading] = useState(false);
    // Exclusão em andamento: IDs de empréstimos e chaves (`loanId::bookId`) de livros.
    const [deletingLoanIds, setDeletingLoanIds] = useState<Set<string>>(new Set());
    const [deletingBookKeys, setDeletingBookKeys] = useState<Set<string>>(new Set());
    const deleteLocksRef = React.useRef<Set<string>>(new Set());

    // ── Seleção para devolução em lote ───────────────────────────────────────
    // Chave composta "loanId::bookId" para saber exatamente qual exemplar foi marcado.
    const [selectedBookKeys, setSelectedBookKeys] = useState<Set<string>>(new Set());
    const [showBatchReturnModal, setShowBatchReturnModal] = useState(false);
    const [isBatchReturning, setIsBatchReturning] = useState(false);
    const batchReturnLockRef = React.useRef(false);
    // Fluxo do modal de devolução em lote: confirmação → processamento com progresso → resultado.
    const [batchPhase, setBatchPhase] = useState<'confirm' | 'processing' | 'done' | 'error'>('confirm');
    const [batchItems, setBatchItems] = useState<{ loan: BookLoan; bookIds: string[] }[]>([]);
    const [batchLoanStatus, setBatchLoanStatus] = useState<Record<string, 'pending' | 'saving' | 'done' | 'error'>>({});
    const [batchIsRefreshing, setBatchIsRefreshing] = useState(false);
    const [batchSummary, setBatchSummary] = useState<{
        books: number;
        people: number;
        failed: { loanId: string; personName: string; message: string }[];
    } | null>(null);
    const [search, setSearch] = useState('');
    const [returnSearch, setReturnSearch] = useState('');
    const [personTypeFilter, setPersonTypeFilter] = useState<'ALL' | 'STUDENT' | 'SERVER'>('ALL');

    // New Loan Form State
    const [selectedPeople, setSelectedPeople] = useState<Person[]>([]);
    const [selectedBooks, setSelectedBooks] = useState<{ id: string, title: string, code?: string, series?: string, status?: 'Ativo' | 'Devolvido', loanDate?: string }[]>([]);
    const [personSearch, setPersonSearch] = useState('');
    const [bookSearch, setBookSearch] = useState('');
    const [observation, setObservation] = useState('');
    const [searchResultsPeople, setSearchResultsPeople] = useState<Person[]>([]);
    const [isSearchingPeople, setIsSearchingPeople] = useState(false);
    const [selectedPersonIndex, setSelectedPersonIndex] = useState<number | null>(null);
    const [personSearchNotFound, setPersonSearchNotFound] = useState<string[]>([]);
    const [isMultiSearch, setIsMultiSearch] = useState(false);

    const [viewingLoan, setViewingLoan] = useState<BookLoan | null>(null);
    const [editingBookObs, setEditingBookObs] = useState<{ loanId: string, bookId: string, value: string } | null>(null);
    const [expandedBookIdInModal, setExpandedBookIdInModal] = useState<string | null>(null);
    const [selectedCampusId, setSelectedCampusId] = useState<string>(
        (user.level === UserLevel.ADMIN ? adminGlobalCampusId : user.campus_id) || ''
    );
    const [selectedSetorId, setSelectedSetorId] = useState<string>(
        (user.level === UserLevel.ADMIN ? adminGlobalSetorId : user.setor_id) || ''
    );

    // Sync with global admin campus selector
    React.useEffect(() => {
        if (user.level === UserLevel.ADMIN && adminGlobalCampusId !== undefined) {
            setSelectedCampusId(adminGlobalCampusId || '');
        }
    }, [adminGlobalCampusId, user.level]);

    React.useEffect(() => {
        if (user.level === UserLevel.ADMIN && adminGlobalSetorId !== undefined) {
            setSelectedSetorId(adminGlobalSetorId || '');
        }
    }, [adminGlobalSetorId, user.level]);
    const [selectedSeries, setSelectedSeries] = useState<string>('');
    const [isBookInputFocused, setIsBookInputFocused] = useState(false);
    const [isSeriesSelectFocused, setIsSeriesSelectFocused] = useState(false);
    const [isMPToggleFocused, setIsMPToggleFocused] = useState(false);
    const [isBookListExpanded, setIsBookListExpanded] = useState(false);
    const [showMPBooks, setShowMPBooks] = useState(false);


    const isAdmin = user.level === UserLevel.ADMIN;
    const canDeleteLoans = user.level === UserLevel.ADMIN || user.level === UserLevel.ADVANCED;
    // Regra de exclusão: Administrador pode excluir qualquer registro.
    // O Avançado só pode excluir enquanto o empréstimo/livro ainda não foi devolvido.
    const canDeleteLoan = useCallback((loan: BookLoan) =>
        isAdmin || (canDeleteLoans && loan.status !== BookLoanStatus.RETURNED && loan.books.every(b => b.status !== 'Devolvido')),
        [isAdmin, canDeleteLoans]);

    const isLoanDeletionBusy = useCallback((loanId: string) => {
        for (const key of deleteLocksRef.current) {
            if (key === `loan:${loanId}` || key.startsWith(`book:${loanId}::`)) return true;
        }
        return false;
    }, []);

    const handleDeleteLoan = useCallback(async (loan: BookLoan) => {
        if (isLoanDeletionBusy(loan.id)) return;
        if (!window.confirm(`Excluir permanentemente o empréstimo de ${loan.personName}?\n\nEsta ação remove o registro do histórico e não pode ser desfeita.`)) return;
        if (isLoanDeletionBusy(loan.id)) return;

        const lockKey = `loan:${loan.id}`;
        deleteLocksRef.current.add(lockKey);
        setDeletingLoanIds(prev => new Set(prev).add(loan.id));

        let deleted = false;
        try {
            await StorageService.deleteBookLoan(loan.id);
            deleted = true;
        } catch (error) {
            console.error('Erro ao excluir empréstimo:', error);
            alert('Erro ao excluir empréstimo.');
        }

        if (deleted) {
            // Só encerra o estado "Excluindo..." depois que a lista for atualizada,
            // evitando que o registro pareça voltar por alguns instantes.
            try {
                await Promise.resolve(onUpdate());
            } catch (error) {
                console.error('Erro ao atualizar lista após excluir empréstimo:', error);
            }
            setViewingLoan(prev => (prev?.id === loan.id ? null : prev));
        }

        deleteLocksRef.current.delete(lockKey);
        setDeletingLoanIds(prev => {
            const next = new Set(prev);
            next.delete(loan.id);
            return next;
        });
    }, [onUpdate, isLoanDeletionBusy]);

    const handleDeleteBookFromLoan = useCallback(async (loan: BookLoan, book: BookLoan['books'][number]) => {
        const compositeKey = bookDeleteKey(loan.id, book.id);
        const lockKey = `book:${compositeKey}`;
        if (isLoanDeletionBusy(loan.id)) return;
        if (!window.confirm(`Excluir permanentemente o livro "${book.title}" deste empréstimo?\n\nEsta ação não pode ser desfeita.`)) return;
        if (isLoanDeletionBusy(loan.id)) return;

        const remainingBooks = loan.books.filter(b => b.id !== book.id);
        const isLastBook = remainingBooks.length === 0;

        deleteLocksRef.current.add(lockKey);
        if (isLastBook) deleteLocksRef.current.add(`loan:${loan.id}`);
        setDeletingBookKeys(prev => new Set(prev).add(compositeKey));
        if (isLastBook) setDeletingLoanIds(prev => new Set(prev).add(loan.id));

        let deleted = false;
        try {
            if (isLastBook) {
                await StorageService.deleteBookLoan(loan.id);
            } else {
                const now = new Date().toISOString();
                const allReturned = remainingBooks.every(b => b.status === 'Devolvido');
                const updatedLoan: BookLoan = {
                    ...loan,
                    books: remainingBooks,
                    status: allReturned ? BookLoanStatus.RETURNED : BookLoanStatus.ACTIVE,
                    returnDate: allReturned ? (loan.returnDate || now) : loan.returnDate,
                    history: [
                        ...(loan.history || []),
                        {
                            action: `Livro excluído do empréstimo: ${book.title} (#${book.code || 'S/C'})`,
                            user: user.name,
                            timestamp: now
                        }
                    ]
                };
                await StorageService.saveBookLoan(updatedLoan);
            }
            deleted = true;
        } catch (error) {
            console.error('Erro ao excluir livro do empréstimo:', error);
            alert('Erro ao excluir livro do empréstimo.');
        }

        if (deleted) {
            try {
                await Promise.resolve(onUpdate());
            } catch (error) {
                console.error('Erro ao atualizar lista após excluir livro:', error);
            }
            setViewingLoan(prev => {
                if (prev?.id !== loan.id) return prev;
                return isLastBook ? null : { ...prev, books: remainingBooks };
            });
        }

        deleteLocksRef.current.delete(lockKey);
        if (isLastBook) deleteLocksRef.current.delete(`loan:${loan.id}`);
        setDeletingBookKeys(prev => {
            const next = new Set(prev);
            next.delete(compositeKey);
            return next;
        });
        if (isLastBook) {
            setDeletingLoanIds(prev => {
                const next = new Set(prev);
                next.delete(loan.id);
                return next;
            });
        }
    }, [onUpdate, user.name, isLoanDeletionBusy]);

    const handleAddBook = (book: Book) => {
        if (selectedBooks.find(b => b.id === book.id)) return;
        setSelectedBooks([...selectedBooks, {
            id: book.id,
            title: book.title,
            code: book.code,
            series: book.series,
            status: 'Ativo',
            loanDate: new Date().toISOString()
        }]);
    };

    const handleRemoveBook = (bookId: string) => {
        setSelectedBooks(selectedBooks.filter(b => b.id !== bookId));
    };

    const handleCreateLoan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedPeople.length === 0 || selectedBooks.length === 0) {
            alert('Selecione pelo menos uma pessoa e pelo menos um livro.');
            return;
        }

        const hasMP = selectedBooks.some(b => b.code?.endsWith('MP'));
        if (hasMP) {
            if (!confirm('Você selecionou um "Manual do Professor" (MP). Tem certeza que deseja emprestá-lo?')) {
                return;
            }
        }

        setIsLoading(true);
        try {
            const now = new Date().toISOString();

            const booksToAdd = selectedBooks.map(b => ({
                ...b,
                status: 'Ativo' as const,
                loanDate: now,
                loanedBy: user.name,
                observation: (document.getElementById(`book-obs-${b.id}`) as HTMLInputElement)?.value || ''
            }));

            let totalLent = 0;
            let affectedPeople = 0;

            // Processa o empréstimo para cada pessoa selecionada
            for (const person of selectedPeople) {
                const existingActiveLoan = loans.find(l =>
                    l.personMatricula === person.matricula &&
                    l.status === BookLoanStatus.ACTIVE
                );

                if (existingActiveLoan) {
                    const duplicates = booksToAdd.filter(newBook =>
                        existingActiveLoan.books.some(eb => eb.id === newBook.id && eb.status === 'Ativo')
                    );
                    const finalBooksToAdd = booksToAdd.filter(newBook =>
                        !existingActiveLoan.books.some(eb => eb.id === newBook.id && eb.status === 'Ativo')
                    );

                    if (finalBooksToAdd.length === 0) continue;

                    if (duplicates.length > 0) {
                        if (!confirm(`${person.name} já possui:\n${duplicates.map(d => `• ${d.title}`).join('\n')}\n\nIgnorar duplicados e adicionar apenas os novos?`)) {
                            // Empréstimos já gravados para as pessoas anteriores precisam refletir na tela
                            onUpdate();
                            setIsLoading(false);
                            return;
                        }
                    }

                    const updatedLoan: BookLoan = {
                        ...existingActiveLoan,
                        setor_id: isAdmin ? selectedSetorId : existingActiveLoan.setor_id,
                        books: [...existingActiveLoan.books, ...finalBooksToAdd],
                        history: [
                            ...(existingActiveLoan.history || []),
                            {
                                action: `Novos livros adicionados: ${finalBooksToAdd.map(b => `${b.title} (#${b.code || 'S/C'})`).join(', ')}`,
                                user: user.name,
                                timestamp: now
                            }
                        ]
                    };

                    await StorageService.saveBookLoan(updatedLoan);
                    totalLent += finalBooksToAdd.length;
                    affectedPeople++;
                } else {
                    // Criar novo empréstimo
                    const newLoan: BookLoan = {
                        id: Math.random().toString(36).substr(2, 9),
                        personName: person.name,
                        personMatricula: person.matricula, // Garantindo o mapeamento da matrícula
                        books: booksToAdd.map(b => ({ ...b })),
                        loanedBy: user.name,
                        loanDate: now,
                        status: BookLoanStatus.ACTIVE,
                        observation,
                        campus_id: user.level === UserLevel.ADMIN ? (selectedCampusId || user.campus_id) : user.campus_id,
                        setor_id: isAdmin ? selectedSetorId : user.setor_id || null,
                        history: [{
                            action: `Empréstimo inicial: ${booksToAdd.map(b => `${b.title} (#${b.code || 'S/C'})`).join(', ')}`,
                            user: user.name,
                            timestamp: now
                        }]
                    };

                    await StorageService.saveBookLoan(newLoan);
                    totalLent += booksToAdd.length;
                    affectedPeople++;
                }
            }

            if (totalLent > 0) {
                alert(`${totalLent} livro(s) emprestado(s) com sucesso para ${affectedPeople} pessoa(s)!`);
            } else {
                alert('Nenhum novo livro foi emprestado (todos os selecionados já estavam em aberto).');
            }

            onUpdate();
            setShowLoanModal(false);
            setSelectedPeople([]);
            setSelectedBooks([]);
            setPersonSearch('');
            setSearchResultsPeople([]);
            setSelectedPersonIndex(null);
            setPersonSearchNotFound([]);
            setIsMultiSearch(false);
            setBookSearch('');
            setObservation('');
            setShowMPBooks(false);
            setIsBookListExpanded(false);
            setPersonTypeFilter('ALL');
        } catch (err) {
            alert('Erro ao processar empréstimo.');
        } finally {
            setIsLoading(false);
        }
    };

    const handlePartialReturn = async (loan: BookLoan, bookIds: string[]) => {
        if (bookIds.length === 0) return;

        setIsLoading(true);
        try {
            const now = new Date().toISOString();
            const updatedBooks = loan.books.map(b => {
                if (bookIds.includes(b.id)) {
                    return { ...b, status: 'Devolvido' as const, returnDate: now, returnedBy: user.name };
                }
                return b;
            });

            const allReturned = updatedBooks.every(b => b.status === 'Devolvido');
            const returnedTitles = loan.books.filter(b => bookIds.includes(b.id)).map(b => `${b.title} (#${b.code || 'S/C'})`).join(', ');

            const updatedLoan: BookLoan = {
                ...loan,
                books: updatedBooks,
                status: allReturned ? BookLoanStatus.RETURNED : BookLoanStatus.ACTIVE,
                returnDate: allReturned ? now : loan.returnDate,
                history: [
                    ...(loan.history || []),
                    {
                        action: `Devolução parcial: ${returnedTitles}`,
                        user: user.name,
                        timestamp: now
                    }
                ]
            };

            await StorageService.saveBookLoan(updatedLoan);
            onUpdate();
            setShowPartialReturnModal(false);
            setSelectedLoanForReturn(null);
            setReturnSelectedBookIds(new Set());
            setReturnSearch('');
            alert('Devolução registrada com sucesso!');
        } catch (err) {
            alert('Erro ao processar devolução.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveBookObservation = async (loanId: string, bookId: string, obs: string) => {
        const loan = loans.find(l => l.id === loanId);
        if (!loan) return;

        setIsLoading(true);
        try {
            const now = new Date().toISOString();
            const updatedBooks = loan.books.map(b => {
                if (b.id === bookId) {
                    return { ...b, observation: obs };
                }
                return b;
            });

            const updatedLoan: BookLoan = {
                ...loan,
                books: updatedBooks,
                history: [
                    ...(loan.history || []),
                    {
                        action: `Observação adicionada ao livro ${loan.books.find(b => b.id === bookId)?.title}: ${obs}`,
                        user: user.name,
                        timestamp: now
                    }
                ]
            };

            await StorageService.saveBookLoan(updatedLoan);
            onUpdate();
            setEditingBookObs(null);
            // Update viewingLoan to reflect the change in the UI immediately
            setViewingLoan(updatedLoan);
            alert('Observação salva com sucesso!');
        } catch (err) {
            alert('Erro ao salvar observação.');
        } finally {
            setIsLoading(false);
        }
    };

    const normalizeText = (text: string) => {
        return text
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
    };

    const enrichedLoans = loans; // A matrícula já deve vir do banco agora

    const matchesLoanSearch = (l: BookLoan) => {
        if (!search.trim()) return true;
        const searchTerms = normalizeText(search).split(/\s+/).filter((t: string) => t.length > 0);
        const loanText = normalizeText(`${l.personName} ${l.personMatricula || ''} ${l.books.map(b => `${b.title} ${b.code || ''}`).join(' ')}`);
        return searchTerms.every((term: string) => loanText.includes(term));
    };

    const filteredLoans = enrichedLoans.filter(matchesLoanSearch);

    // Base da aba "Empréstimos Ativos".
    const allActiveLoans = enrichedLoans.filter(l => l.status === BookLoanStatus.ACTIVE);

    // Base filtrada por tipo de pessoa (usada apenas para os itens ainda não selecionados).
    const allActiveLoansForType = allActiveLoans.filter(l => {
        if (personTypeFilter === 'STUDENT') return l.personType === 'Aluno';
        if (personTypeFilter === 'SERVER') return l.personType === 'Servidor';
        return true;
    });

    const historicalLoans = filteredLoans.filter(l => {
        const matchesStatus = l.status === BookLoanStatus.RETURNED;
        if (!matchesStatus) return false;
        if (personTypeFilter === 'STUDENT') return l.personType === 'Aluno';
        if (personTypeFilter === 'SERVER') return l.personType === 'Servidor';
        return true;
    });

    // Group historical loans by student (personMatricula)
    const groupedHistory = React.useMemo(() => {
        const map = new Map<string, BookLoan[]>();
        historicalLoans.forEach(loan => {
            const key = loan.personMatricula || loan.personName;
            const group = map.get(key) || [];
            group.push(loan);
            map.set(key, group);
        });
        // Ordena cada grupo pela devolução mais recente
        map.forEach(group => group.sort((a, b) =>
            getLoanReturnSortTime(b) - getLoanReturnSortTime(a) ||
            new Date(b.loanDate).getTime() - new Date(a.loanDate).getTime()
        ));
        // Ordena os grupos pela devolução mais recente
        return Array.from(map.values()).sort((a, b) =>
            getLoanReturnSortTime(b[0]) - getLoanReturnSortTime(a[0]) ||
            new Date(b[0].loanDate).getTime() - new Date(a[0].loanDate).getTime()
        );
    }, [historicalLoans]);
    const handlePersonSearchChange = (val: string) => {
        setPersonSearch(val);
        // Clear results on change, matching FoundItemsTab behavior
        setSearchResultsPeople([]);
        setPersonSearchNotFound([]);
        setIsMultiSearch(false);
        setSelectedPersonIndex(null);
    };

    const performPersonSearch = async () => {
        const raw = personSearch.trim();
        if (raw.length < 2) return;

        const campusFilter = user.level === UserLevel.ADMIN ? undefined : user.campus_id;
        const parts = raw.split(/[,;]+/).map(p => p.trim()).filter(Boolean);

        setIsSearchingPeople(true);
        try {
            // Múltiplas matrículas separadas por vírgula/ponto e vírgula
            if (parts.length > 1) {
                setIsMultiSearch(true);
                const found = await StorageService.getPeopleByMatriculas(parts, campusFilter);
                const foundByMatricula = new Map(found.map(p => [(p.matricula || '').trim().toLowerCase(), p]));

                const results: Person[] = [];
                const seen = new Set<string>();
                for (const m of parts) {
                    const key = m.toLowerCase();
                    const person = foundByMatricula.get(key);
                    if (person && !seen.has(key)) {
                        seen.add(key);
                        results.push(person);
                    }
                }

                setSearchResultsPeople(results);
                setPersonSearchNotFound(parts.filter(m => !foundByMatricula.has(m.toLowerCase())));
                setSelectedPersonIndex(results.length > 0 ? 0 : null);
            } else {
                // Busca por nome ou matrícula
                setIsMultiSearch(false);
                const results = await StorageService.searchPeople(raw, 10, campusFilter);
                setSearchResultsPeople(results);
                const looksLikeMatricula = /^[0-9A-Za-z._-]+$/.test(raw) && /\d{3,}/.test(raw);
                setPersonSearchNotFound(results.length === 0 && looksLikeMatricula ? [raw] : []);
                setSelectedPersonIndex(results.length > 0 ? 0 : null);
            }
        } catch (err) {
            console.error("Erro busca pessoas:", err);
        } finally {
            setIsSearchingPeople(false);
        }
    };

    const handleAddPerson = (p: Person, keepResults = false) => {
        if (!selectedPeople.find(lp => lp.matricula === p.matricula)) {
            setSelectedPeople(prev => [...prev, p]);
        }
        if (keepResults) {
            setSearchResultsPeople(prev => prev.filter(r => r.matricula !== p.matricula));
            setSelectedPersonIndex(null);
        } else {
            setPersonSearch('');
            setSearchResultsPeople([]);
            setPersonSearchNotFound([]);
            setIsMultiSearch(false);
            setSelectedPersonIndex(null);
        }
    };

    const handleAddAllFound = () => {
        setSelectedPeople(prev => {
            const existing = new Set(prev.map(p => p.matricula));
            const toAdd = searchResultsPeople.filter(p => !existing.has(p.matricula));
            return toAdd.length > 0 ? [...prev, ...toAdd] : prev;
        });
        setPersonSearch('');
        setSearchResultsPeople([]);
        setPersonSearchNotFound([]);
        setIsMultiSearch(false);
        setSelectedPersonIndex(null);
    };

    const handlePersonSearchKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (searchResultsPeople.length > 0) {
                setSelectedPersonIndex(prev => 
                    prev === null || prev === searchResultsPeople.length - 1 ? 0 : prev + 1
                );
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (searchResultsPeople.length > 0) {
                setSelectedPersonIndex(prev => 
                    prev === null || prev === 0 ? searchResultsPeople.length - 1 : prev - 1
                );
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (/[,;]/.test(personSearch)) {
                performPersonSearch();
            } else if (selectedPersonIndex !== null && searchResultsPeople[selectedPersonIndex]) {
                handleAddPerson(searchResultsPeople[selectedPersonIndex]);
            } else if (personSearch.trim().length >= 2) {
                performPersonSearch();
            }
        }
    };

    const filteredLoanBooks = React.useMemo(() => {
        const searchTerms = normalizeText(bookSearch).split(/\s+/).filter(t => t.length > 0);
        const selectedBookIds = new Set(selectedBooks.map(b => b.id));

        return books.filter(b => {
            // Filter out already selected books
            if (selectedBookIds.has(b.id)) return false;

            // Filter MP books if not toggled
            const isMP = b.code?.endsWith('MP');
            if (isMP && !showMPBooks) return false;

            // Filter by series if selected
            if (selectedSeries && b.series !== selectedSeries) return false;

            if (searchTerms.length === 0) return true;
            const bookText = normalizeText(`${b.title} ${b.code} ${b.area}`);
            return searchTerms.every(term => bookText.includes(term));
        });
    }, [bookSearch, books, selectedSeries, selectedBooks, showMPBooks]);

    const uniqueSeries = Array.from(new Set(books.map(b => b.series).filter(Boolean))).sort();

    const visiblePersonResults = searchResultsPeople.filter(
        p => !selectedPeople.some(sp => sp.matricula === p.matricula)
    );

    // ── Devolução avulsa (modal de um empréstimo) ────────────────────────────
    const matchesReturnSearch = useCallback((book: BookLoan['books'][number]) => {
        if (!returnSearch) return true;
        const searchLower = returnSearch.toLowerCase();
        return (
            book.title.toLowerCase().includes(searchLower) ||
            (book.code || '').toLowerCase().includes(searchLower) ||
            (book.series || '').toLowerCase().includes(searchLower)
        );
    }, [returnSearch]);

    const returnableBooks = React.useMemo(
        () => (selectedLoanForReturn?.books || []).filter(
            book => book.status !== 'Devolvido' && matchesReturnSearch(book)
        ),
        [selectedLoanForReturn, matchesReturnSearch]
    );

    // Ao abrir outro empréstimo, começa sem livros marcados.
    React.useEffect(() => {
        setReturnSelectedBookIds(new Set());
    }, [selectedLoanForReturn?.id]);

    const toggleReturnBook = (bookId: string) => {
        setReturnSelectedBookIds(prev => {
            const next = new Set(prev);
            if (next.has(bookId)) next.delete(bookId); else next.add(bookId);
            return next;
        });
    };

    const allReturnableSelected =
        returnableBooks.length > 0 && returnableBooks.every(b => returnSelectedBookIds.has(b.id));

    const handleToggleSelectAllReturns = () => {
        const ids = returnableBooks.map(b => b.id);
        if (ids.length === 0) return;
        setReturnSelectedBookIds(prev => {
            const next = new Set(prev);
            if (ids.every(id => prev.has(id))) ids.forEach(id => next.delete(id));
            else ids.forEach(id => next.add(id));
            return next;
        });
    };

    // ── Seleção para devolução em lote ────────────────────────────────────────
    // Chave composta "loanId::bookId" para saber exatamente qual exemplar foi marcado.
    const bookSelectionKey = (loanId: string, bookId: string) => `${loanId}::${bookId}`;

    const getSelectedBookIdsForLoan = useCallback((loan: BookLoan): Set<string> => {
        const ids = new Set<string>();
        loan.books.forEach(book => {
            if (book.status !== 'Devolvido' && selectedBookKeys.has(bookSelectionKey(loan.id, book.id))) {
                ids.add(book.id);
            }
        });
        return ids;
    }, [selectedBookKeys]);

    const hasLoanSelection = useCallback(
        (loan: BookLoan) => getSelectedBookIdsForLoan(loan).size > 0,
        [getSelectedBookIdsForLoan]
    );

    const toggleLoanSelection = (loan: BookLoan) => {
        const activeBooks = loan.books.filter(b => b.status !== 'Devolvido');
        if (activeBooks.length === 0) return;
        const allSelected = activeBooks.every(b => selectedBookKeys.has(bookSelectionKey(loan.id, b.id)));
        setSelectedBookKeys(prev => {
            const next = new Set(prev);
            activeBooks.forEach(b => {
                const key = bookSelectionKey(loan.id, b.id);
                if (allSelected) next.delete(key); else next.add(key);
            });
            return next;
        });
    };

    const toggleBookSelection = (loan: BookLoan, bookId: string) => {
        const key = bookSelectionKey(loan.id, bookId);
        setSelectedBookKeys(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    };

    // Remove seleções que deixaram de existir (ex.: devolução feita em outro lugar).
    React.useEffect(() => {
        setSelectedBookKeys(prev => {
            if (prev.size === 0) return prev;
            const valid = new Set<string>();
            loans.forEach(loan => loan.books.forEach(book => {
                if (book.status !== 'Devolvido') valid.add(bookSelectionKey(loan.id, book.id));
            }));
            let changed = false;
            const next = new Set<string>();
            prev.forEach(key => {
                if (valid.has(key)) next.add(key); else changed = true;
            });
            return changed ? next : prev;
        });
    }, [loans]);

    // Empréstimos + livros marcados, prontos para a confirmação.
    const selectedLoansForReturn = React.useMemo(() => {
        return loans
            .filter(loan => loan.status === BookLoanStatus.ACTIVE)
            .map(loan => ({
                loan,
                bookIds: loan.books
                    .filter(b => b.status !== 'Devolvido' && selectedBookKeys.has(bookSelectionKey(loan.id, b.id)))
                    .map(b => b.id),
            }))
            .filter(item => item.bookIds.length > 0);
    }, [loans, selectedBookKeys]);

    const selectedBookCount = selectedLoansForReturn.reduce((total, item) => total + item.bookIds.length, 0);

    const clearBatchSelection = () => setSelectedBookKeys(new Set());

    // Progresso da devolução em lote (derivado dos status por empréstimo).
    const batchAttemptedCount = batchItems.reduce((count, { loan }) => {
        const status = batchLoanStatus[loan.id];
        return count + (status === 'done' || status === 'error' ? 1 : 0);
    }, 0);
    const batchPercent = batchItems.length > 0 ? Math.round((batchAttemptedCount / batchItems.length) * 100) : 0;
    const batchSavingPerson = batchItems.find(({ loan }) => batchLoanStatus[loan.id] === 'saving')?.loan.personName;

    const openBatchReturnModal = () => {
        if (isBatchReturning) return;
        setBatchPhase('confirm');
        setBatchItems([]);
        setBatchLoanStatus({});
        setBatchIsRefreshing(false);
        setBatchSummary(null);
        setShowBatchReturnModal(true);
    };

    const closeBatchReturnModal = () => {
        if (isBatchReturning) return;
        setShowBatchReturnModal(false);
        setBatchPhase('confirm');
        setBatchItems([]);
        setBatchLoanStatus({});
        setBatchIsRefreshing(false);
        setBatchSummary(null);
    };

    const handleBatchReturn = async () => {
        if (selectedLoansForReturn.length === 0 || isBatchReturning || batchReturnLockRef.current) return;
        batchReturnLockRef.current = true;

        // Snapshot da seleção no momento da confirmação — a lista continua visível mesmo
        // depois que os itens devolvidos saem da seleção.
        const items = selectedLoansForReturn.map(({ loan, bookIds }) => ({ loan, bookIds }));
        const initialStatuses: Record<string, 'pending' | 'saving' | 'done' | 'error'> = {};
        items.forEach(({ loan }) => { initialStatuses[loan.id] = 'pending'; });

        setIsBatchReturning(true);
        setBatchPhase('processing');
        setBatchItems(items);
        setBatchLoanStatus(initialStatuses);
        setBatchIsRefreshing(false);
        setBatchSummary(null);

        const now = new Date().toISOString();
        let totalReturned = 0;
        let peopleReturned = 0;
        const succeededKeys = new Set<string>();
        const failed: { loanId: string; personName: string; message: string }[] = [];

        for (const { loan, bookIds } of items) {
            setBatchLoanStatus(prev => ({ ...prev, [loan.id]: 'saving' }));

            const idSet = new Set(bookIds);
            const updatedBooks = loan.books.map(book =>
                idSet.has(book.id)
                    ? { ...book, status: 'Devolvido' as const, returnDate: now, returnedBy: user.name }
                    : book
            );
            const allReturned = updatedBooks.every(book => book.status === 'Devolvido');
            const returnedTitles = loan.books
                .filter(book => idSet.has(book.id))
                .map(book => `${book.title} (#${book.code || 'S/C'})`)
                .join(', ');

            try {
                await StorageService.saveBookLoan({
                    ...loan,
                    books: updatedBooks,
                    status: allReturned ? BookLoanStatus.RETURNED : BookLoanStatus.ACTIVE,
                    returnDate: allReturned ? now : loan.returnDate,
                    history: [
                        ...(loan.history || []),
                        {
                            action: `Devolução em lote: ${returnedTitles}`,
                            user: user.name,
                            timestamp: now,
                        },
                    ],
                });

                totalReturned += bookIds.length;
                peopleReturned++;
                bookIds.forEach(bookId => succeededKeys.add(bookSelectionKey(loan.id, bookId)));
                setBatchLoanStatus(prev => ({ ...prev, [loan.id]: 'done' }));
            } catch (error) {
                console.error('Erro ao devolver empréstimo em lote:', loan.personName, error);
                failed.push({
                    loanId: loan.id,
                    personName: loan.personName,
                    message: (error instanceof Error && error.message) || 'Erro desconhecido',
                });
                setBatchLoanStatus(prev => ({ ...prev, [loan.id]: 'error' }));
            }
        }

        // Só remove da seleção o que foi realmente devolvido; o que falhou continua marcado para nova tentativa.
        if (succeededKeys.size > 0) {
            setSelectedBookKeys(prev => {
                const next = new Set(prev);
                succeededKeys.forEach(key => next.delete(key));
                return next;
            });
        }

        // Atualiza os dados da tela antes de mostrar o resultado.
        setBatchIsRefreshing(true);
        try {
            await Promise.resolve(onUpdate());
        } catch (error) {
            console.error('Erro ao atualizar lista após devolução em lote:', error);
        } finally {
            setBatchIsRefreshing(false);
        }

        setBatchSummary({ books: totalReturned, people: peopleReturned, failed });
        setBatchPhase(failed.length > 0 ? 'error' : 'done');
        setIsBatchReturning(false);
        batchReturnLockRef.current = false;
    };
    // ─────────────────────────────────────────────────────────────────────────

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 30;

    // Reset pagination when filters change
    React.useEffect(() => {
        setCurrentPage(1);
    }, [search, activeSubTab, personTypeFilter]);

    // Selecionados ficam fixos no topo, mesmo que a busca ou o filtro mudem.
    const pinnedActiveLoans = React.useMemo(
        () => allActiveLoans.filter(hasLoanSelection),
        [allActiveLoans, hasLoanSelection]
    );

    const unpinnedFilteredActiveLoans = React.useMemo(
        () => allActiveLoansForType.filter(l => !hasLoanSelection(l) && matchesLoanSearch(l)),
        // `search` entra na dependência porque matchesLoanSearch lê o valor atual.
        [allActiveLoansForType, hasLoanSelection, search]
    );

    const activeLoans = React.useMemo(
        () => [...pinnedActiveLoans, ...unpinnedFilteredActiveLoans],
        [pinnedActiveLoans, unpinnedFilteredActiveLoans]
    );

    const totalPages = Math.ceil((activeSubTab === 'current' ? unpinnedFilteredActiveLoans.length : groupedHistory.length) / itemsPerPage);

    // Evita ficar em uma página que deixou de existir após selecionar/filtrar.
    React.useEffect(() => {
        setCurrentPage(prev => Math.min(prev, Math.max(1, totalPages)));
    }, [totalPages]);

    const paginatedActive = React.useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return unpinnedFilteredActiveLoans.slice(start, start + itemsPerPage);
    }, [unpinnedFilteredActiveLoans, currentPage]);

    const displayedActiveLoans = React.useMemo(
        () => [...pinnedActiveLoans, ...paginatedActive],
        [pinnedActiveLoans, paginatedActive]
    );

    const paginatedHistory = React.useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return groupedHistory.slice(start, start + itemsPerPage);
    }, [groupedHistory, currentPage]);

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-4">
                <div className="flex flex-wrap gap-2 sm:gap-4 items-center w-full md:w-auto border-b border-gray-200 md:border-b-0">
                    <button
                        onClick={() => setActiveSubTab('current')}
                        className={`pb-2 px-2 sm:px-4 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeSubTab === 'current' ? 'border-ifrn-green text-ifrn-green' : 'border-transparent text-gray-500'}`}
                    >
                        Empréstimos Ativos ({allActiveLoans.length})
                    </button>
                    <button
                        onClick={() => setActiveSubTab('history')}
                        className={`pb-2 px-2 sm:px-4 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeSubTab === 'history' ? 'border-ifrn-green text-ifrn-green' : 'border-transparent text-gray-500'}`}
                    >
                        Histórico
                    </button>
                </div>

                <div className="flex gap-1 sm:gap-2 bg-gray-100 p-1 rounded-lg w-full md:w-auto">
                    <button
                        onClick={() => setPersonTypeFilter('ALL')}
                        className={`flex-1 md:flex-none px-2 sm:px-3 py-1.5 rounded-md text-xs font-bold transition-all whitespace-nowrap ${personTypeFilter === 'ALL' ? 'bg-white text-ifrn-green shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Todos
                    </button>
                    <button
                        onClick={() => setPersonTypeFilter('STUDENT')}
                        className={`flex-1 md:flex-none px-2 sm:px-3 py-1.5 rounded-md text-xs font-bold transition-all whitespace-nowrap ${personTypeFilter === 'STUDENT' ? 'bg-white text-ifrn-green shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Alunos
                    </button>
                    <button
                        onClick={() => setPersonTypeFilter('SERVER')}
                        className={`flex-1 md:flex-none px-2 sm:px-3 py-1.5 rounded-md text-xs font-bold transition-all whitespace-nowrap ${personTypeFilter === 'SERVER' ? 'bg-white text-ifrn-green shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Servidores
                    </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 w-full md:w-auto">
                    <div className="relative w-full sm:flex-1 md:flex-none md:w-64">
                        <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
                        <input
                            type="text"
                            placeholder="Buscar por aluno ou livro..."
                            className="w-full pl-10 pr-4 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-ifrn-green outline-none"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                    <button
                        onClick={() => setShowLoanModal(true)}
                        className="px-4 py-2 bg-ifrn-green text-white rounded-lg hover:bg-ifrn-darkGreen flex items-center justify-center gap-2 transition-colors font-medium text-sm whitespace-nowrap"
                    >
                        <ArrowRight size={18} /> Novo Empréstimo
                    </button>
                </div>
            </div>

            {/* Dica de uso — some quando já há seleção (a barra verde assume o papel) */}
            {activeSubTab === 'current' && selectedBookCount === 0 && (
                <p className="flex items-center gap-1.5 text-[11px] text-gray-400 font-medium px-1">
                    <CheckSquare size={13} className="text-gray-300" />
                    Marque o check ao lado do nome para devolver vários empréstimos de uma vez. A seleção fica salva mesmo ao mudar a busca.
                </p>
            )}

            {/* Barra de devolução em lote — aparece assim que houver livros marcados */}
            {activeSubTab === 'current' && selectedBookCount > 0 && (
                <div className="sticky top-2 z-30 flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 sm:p-4 rounded-xl bg-gradient-to-r from-emerald-600 to-ifrn-green text-white shadow-lg shadow-emerald-900/20 border border-emerald-500/30">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                            <CheckSquare size={22} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-black">
                                {selectedLoansForReturn.length} pessoa(s) selecionada(s) · {selectedBookCount} livro(s) para devolver
                            </p>
                            <p className="text-[11px] text-white/85">
                                A seleção fica salva mesmo ao mudar ou apagar a busca. Marque mais alunos ou livros na lista abaixo.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto lg:shrink-0">
                        <button
                            type="button"
                            onClick={clearBatchSelection}
                            className="px-3 py-2 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/20 transition-colors justify-center"
                        >
                            Limpar seleção
                        </button>
                        <button
                            type="button"
                            onClick={openBatchReturnModal}
                            className="px-4 py-2 rounded-lg bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-black shadow-sm transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
                        >
                            <Undo2 size={16} /> Devolver em lote ({selectedBookCount})
                        </button>
                    </div>
                </div>
            )}

            {/* Expandable Table Layout */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                {(activeSubTab === 'current' ? activeLoans : groupedHistory).length === 0 ? (
                    <div className="py-16 text-center text-gray-400 border border-dashed border-gray-200 rounded-xl">
                        Nenhum registro encontrado.
                    </div>
                ) : (
                    <>
                        {/* Table Header */}
                        <div className="hidden md:grid md:grid-cols-[24px_32px_1fr_80px_60px_184px] lg:grid-cols-[24px_32px_1fr_80px_60px_100px_100px_184px] gap-x-3 items-center px-4 py-2.5 bg-gray-50 border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                            <span className="w-6" />
                            <span className="w-5" />
                            <span>Aluno</span>
                            <span className="hidden md:block text-right">{activeSubTab === 'history' ? 'Devolução' : 'Data'}</span>
                            <span className="text-center">Livros</span>
                            <span className="hidden lg:block text-right">Operador</span>
                            <span className="hidden lg:block">Setor</span>
                            <div className="w-[184px]" />
                        </div>

                        {/* Table Rows */}
                        <div className="divide-y divide-gray-50">
                            {activeSubTab === 'current'
                                ? displayedActiveLoans.map(loan => {
                                    const selectedIds = getSelectedBookIdsForLoan(loan);
                                    const isPinned = hasLoanSelection(loan);
                                    return (
                                        <LoanRow
                                            key={loan.id}
                                            loan={loan}
                                            selectable
                                            isPinned={isPinned}
                                            selectedBookIds={selectedIds}
                                            onToggleLoan={() => toggleLoanSelection(loan)}
                                            onToggleBook={(bookId) => toggleBookSelection(loan, bookId)}
                                            onViewDetail={() => setViewingLoan(loan)}
                                            onReturn={() => {
                                                setSelectedLoanForReturn(loan);
                                                setShowPartialReturnModal(true);
                                            }}
                                            onDelete={canDeleteLoan(loan) ? () => handleDeleteLoan(loan) : undefined}
                                            onDeleteBook={canDeleteLoans ? (book) => handleDeleteBookFromLoan(loan, book) : undefined}
                                            canDelete={canDeleteLoans}
                                            canDeleteReturned={isAdmin}
                                            isDeletingLoan={deletingLoanIds.has(loan.id)}
                                            deletingBookKeys={deletingBookKeys}
                                            setores={setores}
                                        />
                                    );
                                })
                                : paginatedHistory.map(group => (
                                    group.length === 1
                                        ? <LoanRow
                                            key={group[0].id}
                                            loan={group[0]}
                                            onViewDetail={() => setViewingLoan(group[0])}
                                            onReturn={() => {
                                                setSelectedLoanForReturn(group[0]);
                                                setShowPartialReturnModal(true);
                                            }}
                                            onDelete={isAdmin ? () => handleDeleteLoan(group[0]) : undefined}
                                            onDeleteBook={isAdmin ? (book) => handleDeleteBookFromLoan(group[0], book) : undefined}
                                            canDelete={isAdmin}
                                            canDeleteReturned={isAdmin}
                                            isDeletingLoan={deletingLoanIds.has(group[0].id)}
                                            deletingBookKeys={deletingBookKeys}
                                            setores={setores}
                                          />
                                        : <StudentLoanGroup
                                            key={group[0].personMatricula || group[0].personName}
                                            loans={group}
                                            onViewDetail={loan => setViewingLoan(loan)}
                                            onReturn={loan => {
                                                setSelectedLoanForReturn(loan);
                                                setShowPartialReturnModal(true);
                                            }}
                                            onDelete={isAdmin ? handleDeleteLoan : undefined}
                                            onDeleteBook={isAdmin ? handleDeleteBookFromLoan : undefined}
                                            canDelete={isAdmin}
                                            canDeleteReturned={isAdmin}
                                            deletingLoanIds={deletingLoanIds}
                                            deletingBookKeys={deletingBookKeys}
                                            setores={setores}
                                          />
                                ))
                            }
                        </div>

                        {/* Pagination UI */}
                        {totalPages > 1 && (
                            <div className="px-3 sm:px-4 py-3 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row items-center gap-3 sm:justify-between">
                                <div className="text-xs text-gray-500 font-medium text-center sm:text-left">
                                    Mostrando <span className="text-gray-900">{(activeSubTab === 'current' ? paginatedActive : paginatedHistory).length}</span> de <span className="text-gray-900">{(activeSubTab === 'current' ? unpinnedFilteredActiveLoans : groupedHistory).length}</span> {(activeSubTab === 'current' ? 'empréstimos' : 'alunos no histórico')}
                                </div>
                                <div className="flex flex-wrap items-center justify-center gap-1">
                                    <button
                                        disabled={currentPage === 1}
                                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                        className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-bold disabled:opacity-30 hover:bg-white transition-colors"
                                    >
                                        Anterior
                                    </button>
                                    {[...Array(totalPages)].map((_, i) => {
                                        const pageNum = i + 1;
                                        if (
                                            pageNum === 1 ||
                                            pageNum === totalPages ||
                                            (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                                        ) {
                                            return (
                                                <button
                                                    key={pageNum}
                                                    onClick={() => setCurrentPage(pageNum)}
                                                    className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${currentPage === pageNum ? 'bg-ifrn-green text-white shadow-md shadow-green-100' : 'hover:bg-gray-100 text-gray-600'}`}
                                                >
                                                    {pageNum}
                                                </button>
                                            );
                                        }
                                        if (pageNum === 2 || pageNum === totalPages - 1) {
                                            return <span key={pageNum} className="text-gray-300 px-1 text-xs">...</span>;
                                        }
                                        return null;
                                    })}
                                    <button
                                        disabled={currentPage === totalPages}
                                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                        className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-bold disabled:opacity-30 hover:bg-white transition-colors"
                                    >
                                        Próximo
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            <Modal
                isOpen={showLoanModal}
                onClose={() => {
                    setShowLoanModal(false);
                    setSelectedPeople([]);
                    setSelectedBooks([]);
                    setShowMPBooks(false);
                    setIsBookListExpanded(false);
                    setPersonSearch('');
                    setSearchResultsPeople([]);
                    setSelectedPersonIndex(null);
                    setPersonSearchNotFound([]);
                    setIsMultiSearch(false);
                    setBookSearch('');
                    setObservation('');
                    setPersonTypeFilter('ALL');
                }}
                title="Novo Empréstimo de Livros"
            >
                <div className="space-y-6">
                    {/* Person Selection */}
                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <label className="block text-xs font-semibold text-gray-500 uppercase">1. Selecionar Aluno(s)/Pessoa(s) ({selectedPeople.length})</label>
                            {isSearchingPeople && (
                                <div className="flex items-center gap-1.5 text-[10px] text-ifrn-green font-bold animate-pulse">
                                    <Loader2 size={12} className="animate-spin" /> Buscando...
                                </div>
                            )}
                        </div>

                        {/* Pessoas já selecionadas */}
                        {selectedPeople.length > 0 && (
                            <div className="space-y-1.5 mb-3">
                                {selectedPeople.map(p => (
                                    <div key={p.matricula || p.name} className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-bold text-blue-900 text-sm break-words leading-snug">{p.name}</p>
                                            <p className="text-[10px] text-blue-700 font-bold uppercase break-words">{p.matricula || 'Não informada'} • {p.type}</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedPeople(prev => prev.filter(x => x.matricula !== p.matricula))}
                                            className="p-1 text-blue-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all shrink-0"
                                            title="Remover pessoa"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Busca para adicionar mais pessoas */}
                        <div className="relative group/search">
                            <Search className="absolute left-3 top-2.5 text-gray-400 group-focus-within/search:text-ifrn-green" size={16} />
                            <input
                                type="text"
                                placeholder={selectedPeople.length === 0 ? 'Nome/matrícula, ou várias matrículas separadas por vírgula...' : 'Adicionar outro aluno...'}
                                className="w-full pl-10 pr-12 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-ifrn-green outline-none"
                                value={personSearch}
                                onFocus={() => setIsBookListExpanded(false)}
                                onChange={e => handlePersonSearchChange(e.target.value)}
                                onKeyDown={handlePersonSearchKeyDown}
                            />
                            <button
                                type="button"
                                onClick={performPersonSearch}
                                className="absolute right-2 top-1.5 p-1 text-gray-400 hover:text-ifrn-green hover:bg-gray-100 rounded-md transition-all active:scale-95"
                                title="Buscar aluno"
                            >
                                <Search size={18} />
                            </button>
                        </div>
                        {(visiblePersonResults.length > 0 || personSearchNotFound.length > 0) && (
                            <div className="mt-2 space-y-1 bg-gray-50 p-2 rounded-lg border border-gray-100 max-h-60 overflow-y-auto">
                                {isMultiSearch && visiblePersonResults.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleAddAllFound}
                                        className="w-full text-left p-2 rounded bg-ifrn-green/10 text-ifrn-darkGreen font-bold text-xs hover:bg-ifrn-green/20 border-b border-ifrn-green/20"
                                    >
                                        Adicionar todos os encontrados ({visiblePersonResults.length})
                                    </button>
                                )}
                                {visiblePersonResults.map((p, idx) => (
                                    <button
                                        key={p.matricula || p.name}
                                        type="button"
                                        onClick={() => handleAddPerson(p, isMultiSearch)}
                                        className={`w-full text-left p-2 rounded text-sm transition-colors flex flex-col ${selectedPersonIndex === idx ? 'bg-ifrn-green/10 border-l-4 border-l-ifrn-green' : 'hover:bg-gray-200 text-gray-700'}`}
                                        onMouseMove={() => setSelectedPersonIndex(idx)}
                                    >
                                        <div className={`font-bold ${selectedPersonIndex === idx ? 'text-ifrn-darkGreen' : ''}`}>{p.name}</div>
                                        <div className="text-[10px] text-gray-400 font-bold uppercase">{p.matricula || 'Não informada'} • {p.type}</div>
                                    </button>
                                ))}
                                {personSearchNotFound.length > 0 && (
                                    <div className="p-2 text-xs text-red-600 bg-red-50 rounded border border-red-100">
                                        Matrícula{personSearchNotFound.length > 1 ? 's' : ''} não encontrada{personSearchNotFound.length > 1 ? 's' : ''}: <span className="font-bold">{personSearchNotFound.join(', ')}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Book Selection */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase mb-2">2. Adicionar Livros</label>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="md:col-span-2 relative">
                                <div className="relative">
                                    <BookIcon className="absolute left-3 top-2.5 text-gray-400" size={16} />
                                    <input
                                        type="text"
                                        placeholder="Buscar livro pelo título ou código..."
                                        className="w-full pl-10 pr-12 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-ifrn-green outline-none"
                                        value={bookSearch}
                                        onChange={e => {
                                            setBookSearch(e.target.value);
                                            if (e.target.value.length > 0) setIsBookListExpanded(true);
                                        }}
                                        onFocus={() => {
                                            setIsBookInputFocused(true);
                                            setIsBookListExpanded(true);
                                        }}
                                        onBlur={() => setTimeout(() => setIsBookInputFocused(false), 200)}
                                    />

                                </div>
                            </div>
                            <div className="relative">
                                <select
                                    value={selectedSeries}
                                    onChange={e => {
                                        setSelectedSeries(e.target.value);
                                        setIsBookListExpanded(true);
                                    }}
                                    onFocus={() => {
                                        setIsSeriesSelectFocused(true);
                                        setIsBookListExpanded(true);
                                    }}
                                    onBlur={() => setTimeout(() => setIsSeriesSelectFocused(false), 200)}
                                    className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-ifrn-green outline-none appearance-none bg-white font-medium text-gray-700"
                                >
                                    <option value="">Todas as Séries</option>
                                    {uniqueSeries.map(series => (
                                        <option key={series} value={series}>{series}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* MP Toggle Checkbox */}
                        <div className="mt-3 flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="showMPBooks"
                                checked={showMPBooks}
                                onChange={e => {
                                    setShowMPBooks(e.target.checked);
                                    setIsBookListExpanded(true);
                                }}
                                onFocus={() => {
                                    setIsMPToggleFocused(true);
                                    setIsBookListExpanded(true);
                                }}
                                onBlur={() => setTimeout(() => setIsMPToggleFocused(false), 200)}
                                className="w-4 h-4 accent-ifrn-green rounded border-gray-300 cursor-pointer"
                            />
                            <label
                                htmlFor="showMPBooks"
                                className="text-xs font-bold text-gray-500 uppercase cursor-pointer select-none"
                                onMouseDown={() => {
                                    setIsMPToggleFocused(true);
                                    setIsBookListExpanded(true);
                                }}
                                onMouseUp={() => setTimeout(() => setIsMPToggleFocused(false), 200)}
                            >
                                Mostrar Livros "Manual do Professor" (MP)
                            </label>
                        </div>
                        {(bookSearch.length > 0 || isBookInputFocused || isSeriesSelectFocused || isMPToggleFocused || isBookListExpanded) && (
                            <div className="mt-2 space-y-1 bg-gray-50 p-2 rounded-lg border border-gray-100 max-h-64 overflow-y-auto">
                                {filteredLoanBooks.map(b => {
                                    const isMP = b.code?.endsWith('MP');
                                    return (
                                        <button
                                            key={b.id}
                                            onClick={() => handleAddBook(b)}
                                            className={`w-full text-left p-2 rounded text-sm hover:bg-gray-200 text-gray-700 transition-colors flex justify-between items-center ${isMP ? 'bg-orange-100/50' : ''}`}
                                        >
                                            <div>
                                                <div className="font-bold">{b.title}</div>
                                                <div className="text-[10px] text-gray-400">{b.code} • {b.series}</div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {isMP && (
                                                    <span className="text-[8px] bg-orange-200 text-orange-900 px-1.5 py-0.5 rounded font-black uppercase tracking-tighter">MP</span>
                                                )}
                                                <Plus size={14} className="text-ifrn-green" />
                                            </div>
                                        </button>
                                    );
                                })}
                                {filteredLoanBooks.length === 0 && <div className="p-2 text-xs text-center text-gray-400">Nenhum resultado.</div>}
                            </div>
                        )}

                        {selectedBooks.length > 0 && (
                            <div className="mt-4 space-y-2">
                                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Livros Selecionados e Observações Específicas</label>
                                {selectedBooks.map(b => {
                                    const isMP = b.code?.endsWith('MP');
                                    return (
                                        <div key={b.id} className={`p-2 rounded-xl border ${isMP ? 'bg-orange-50/30 border-orange-100' : 'bg-gray-50/50 border-gray-100'} flex flex-col gap-2`}>
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className={`px-2 py-0.5 text-[9px] font-black rounded-full border break-words ${isMP ? 'bg-orange-100 text-orange-800 border-orange-200' : 'bg-ifrn-green/10 text-ifrn-darkGreen border-ifrn-green/20'}`}>
                                                        {b.title} <span className="opacity-60 font-medium">({b.code || 'S/C'})</span>
                                                    </span>
                                                </div>
                                                <button onClick={() => handleRemoveBook(b.id)} className="text-gray-400 hover:text-red-500 transition-colors shrink-0"><X size={14} /></button>
                                            </div>
                                            <input 
                                                id={`book-obs-${b.id}`}
                                                type="text"
                                                placeholder="Obs. específica..."
                                                className="w-full px-2 py-1 text-[11px] bg-white border border-gray-100 rounded-lg focus:ring-1 focus:ring-ifrn-green outline-none"
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Observation */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase mb-2">3. Observação (Opcional)</label>
                        <textarea
                            className="w-full border rounded-lg p-3 text-sm focus:ring-2 focus:ring-ifrn-green outline-none h-20 resize-none"
                            placeholder="Adicione observações importantes sobre este empréstimo..."
                            value={observation}
                            onFocus={() => setIsBookListExpanded(false)}
                            onChange={e => setObservation(e.target.value)}
                        />
                    </div>

                    {user.level === UserLevel.ADMIN && (
                        <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 mt-4 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-amber-900 mb-2 uppercase tracking-tight">Câmpus do Empréstimo</label>
                                <select
                                    value={selectedCampusId}
                                    onChange={e => { setSelectedCampusId(e.target.value); setSelectedSetorId(''); }}
                                    className="w-full bg-white border-2 border-amber-200 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-amber-500 outline-none"
                                    required
                                >
                                    <option value="">Selecione um Câmpus...</option>
                                    {campuses.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                                <p className="text-[10px] text-amber-700 mt-1 italic">Administrador: Isto definirá em qual campus este empréstimo será contabilizado.</p>
                            </div>
                            {selectedCampusId && setores.filter(s => s.campus_id === selectedCampusId).length > 0 && (
                                <div>
                                    <label className="block text-xs font-bold text-amber-900 mb-2 uppercase tracking-tight">Setor do Empréstimo</label>
                                    <select
                                        value={selectedSetorId}
                                        onChange={e => setSelectedSetorId(e.target.value)}
                                        className="w-full bg-white border-2 border-amber-200 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-amber-500 outline-none"
                                    >
                                        <option value="">Selecione um Setor...</option>
                                        {setores.filter(s => s.campus_id === selectedCampusId).map(s => (
                                            <option key={s.id} value={s.id}>{s.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="pt-4 sm:pt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 border-t">
                        <button
                            type="button"
                            onClick={() => {
                                setShowLoanModal(false);
                                setSelectedPeople([]);
                                setSelectedBooks([]);
                                setShowMPBooks(false);
                                setIsBookListExpanded(false);
                                setPersonSearch('');
                                setSearchResultsPeople([]);
                                setSelectedPersonIndex(null);
                                setPersonSearchNotFound([]);
                                setIsMultiSearch(false);
                                setBookSearch('');
                                setObservation('');
                            }}
                            className="px-4 py-2.5 sm:py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium border border-gray-200 sm:border-0"
                        >
                            Cancelar
                        </button>
                        <button
                            onClick={handleCreateLoan}
                            disabled={isLoading || selectedPeople.length === 0 || selectedBooks.length === 0}
                            className="px-6 py-2.5 sm:py-2 bg-ifrn-green text-white rounded-lg hover:bg-ifrn-darkGreen font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {isLoading ? <Loader2 className="animate-spin" size={18} /> : `Finalizar Empréstimo${selectedPeople.length > 1 ? ` (${selectedPeople.length} pessoas)` : ''}`}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Partial Return Modal */}
            <Modal
                isOpen={showPartialReturnModal}
                onClose={() => { 
                    setShowPartialReturnModal(false); 
                    setSelectedLoanForReturn(null); 
                    setReturnSearch('');
                }}
                title="Confirmar Devolução de Livros"
            >
                {selectedLoanForReturn && (
                    <div className="space-y-4 sm:space-y-6">
                        <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100/50">
                            <div className="flex items-start justify-between gap-2 mb-1">
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-blue-700 break-words leading-snug">{selectedLoanForReturn.personName}</p>
                                    <p className="text-[10px] font-bold text-blue-500 uppercase break-words">
                                        {selectedLoanForReturn.personMatricula || 'Matrícula não informada'}
                                    </p>
                                </div>
                                <span className="shrink-0 text-[10px] font-bold text-blue-400 uppercase bg-white/50 px-2 py-0.5 rounded-full border border-blue-100">
                                    {selectedLoanForReturn.personType === PersonType.STUDENT ? 'ALUNO' : 'SERVIDOR'}
                                </span>
                            </div>
                            <p className="text-xs text-blue-500 mt-1">Selecione os livros que estão sendo devolvidos agora:</p>
                        </div>

                        {/* Return Search Filter */}
                        <div className="relative group">
                            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${returnSearch ? 'text-ifrn-green' : 'text-gray-400'}`} />
                            <input
                                type="text"
                                placeholder="Filtrar livros por título, código ou série..."
                                value={returnSearch}
                                onChange={(e) => setReturnSearch(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ifrn-green/20 focus:border-ifrn-green transition-all"
                            />
                            {returnSearch && (
                                <button 
                                    onClick={() => setReturnSearch('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-200 transition-colors"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {/* Selecionar todos */}
                        <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between">
                            <span className="text-[11px] font-medium text-gray-400">
                                {returnableBooks.length} livro(s) pendente(s) de devolução
                                {returnSelectedBookIds.size > 0 && (
                                    <span className="ml-1 text-emerald-600 font-bold">• {returnSelectedBookIds.size} marcado(s)</span>
                                )}
                            </span>
                            {returnableBooks.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleToggleSelectAllReturns}
                                    className="text-xs font-bold text-ifrn-green hover:text-ifrn-darkGreen hover:underline transition-colors"
                                >
                                    {allReturnableSelected ? 'Desmarcar todos' : 'Selecionar todos'}
                                </button>
                            )}
                        </div>

                        <div className="space-y-2 max-h-[50vh] sm:max-h-[400px] overflow-y-auto pr-1 custom-scrollbar">
                            {selectedLoanForReturn.books
                                .filter(matchesReturnSearch)
                                .map(book => {
                                    const isMP = book.code?.endsWith('MP');
                                    return (
                                        <div
                                            key={book.id}
                                            className={`group flex items-center justify-between gap-2 p-2.5 sm:p-3 rounded-xl border transition-all ${book.status === 'Devolvido' ? 'bg-gray-50/50 opacity-50 border-gray-100' : isMP ? 'bg-orange-50/30 border-orange-100 hover:border-orange-300' : 'bg-white border-gray-100 hover:border-ifrn-green/50'} ${book.status !== 'Devolvido' ? 'cursor-pointer active:scale-[0.99]' : ''}`}
                                            onClick={() => {
                                                if (book.status === 'Devolvido') return;
                                                toggleReturnBook(book.id);
                                            }}
                                        >
                                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                                                {book.status !== 'Devolvido' && (
                                                    <SelectionCheckbox
                                                        checked={returnSelectedBookIds.has(book.id)}
                                                        onChange={() => toggleReturnBook(book.id)}
                                                        accent={isMP ? 'orange' : 'green'}
                                                        title={returnSelectedBookIds.has(book.id) ? 'Desmarcar este livro' : 'Marcar este livro'}
                                                    />
                                                )}
                                                <div className={`hidden sm:flex shrink-0 p-2 rounded-lg ${book.status === 'Devolvido' ? 'bg-gray-100 text-gray-400' : isMP ? 'bg-orange-100 text-orange-600' : 'bg-green-50 text-ifrn-green'}`}>
                                                    <BookIcon size={16} />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className={`text-sm font-bold break-words leading-snug ${book.status === 'Devolvido' ? 'text-gray-400 line-through' : isMP ? 'text-orange-900' : 'text-gray-700'}`}>
                                                        {book.title}
                                                        {isMP && (
                                                            <span className="ml-2 text-[8px] bg-orange-200 text-orange-900 px-1.5 py-0.5 rounded font-black uppercase tracking-tighter align-middle font-sans">MP</span>
                                                        )}
                                                    </p>
                                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">CÓD: <span className={book.status === 'Devolvido' ? '' : isMP ? 'text-orange-700' : 'text-gray-600'}>{book.code || '---'}</span></span>
                                                        <span className="text-[10px] text-gray-300">•</span>
                                                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">SÉRIE: <span className={book.status === 'Devolvido' ? '' : isMP ? 'text-orange-700' : 'text-gray-600'}>{book.series || '---'}</span></span>
                                                    </div>
                                                    {book.status === 'Devolvido' && (
                                                        <p className="text-[9px] text-emerald-600 font-bold uppercase mt-1 flex flex-wrap items-center gap-1"><CheckCircle size={10} /> Devolvido em {new Date(book.returnDate!).toLocaleDateString('pt-BR')}</p>
                                                    )}
                                                </div>
                                            </div>
                                            {book.status !== 'Devolvido' && returnSelectedBookIds.has(book.id) && (
                                                <CheckCircle size={18} className="text-emerald-500 shrink-0" />
                                            )}
                                        </div>
                                    );
                                })}
                        </div>

                        <div className="pt-4 sm:pt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 border-t bg-white">
                            <button
                                onClick={() => { 
                                    setShowPartialReturnModal(false); 
                                    setSelectedLoanForReturn(null); 
                                    setReturnSearch(''); 
                                }}
                                className="px-5 py-2.5 sm:py-2 text-gray-500 font-bold text-[11px] uppercase tracking-wider hover:bg-gray-100 rounded-xl transition-colors border border-gray-200 sm:border-0"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={() => {
                                    const selectedBookIds = selectedLoanForReturn.books
                                        .filter(b => b.status !== 'Devolvido' && returnSelectedBookIds.has(b.id))
                                        .map(b => b.id);
                                    if (selectedBookIds.length === 0) {
                                        alert('Selecione pelo menos um livro para devolver.');
                                        return;
                                    }
                                    handlePartialReturn(selectedLoanForReturn, selectedBookIds);
                                }}
                                disabled={isLoading}
                                className="px-6 py-2.5 sm:py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {isLoading ? <Loader2 className="animate-spin" size={18} /> : 'Confirmar Devolução'}
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Batch Return Modal: confirmação → processamento com progresso → resultado */}
            <Modal
                isOpen={showBatchReturnModal}
                onClose={closeBatchReturnModal}
                title={
                    batchPhase === 'processing'
                        ? 'Devolvendo em Lote…'
                        : batchPhase === 'done' || batchPhase === 'error'
                            ? 'Resultado da Devolução em Lote'
                            : 'Confirmar Devolução em Lote'
                }
            >
                {batchPhase === 'confirm' && (
                    <div className="space-y-5">
                        <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4">
                            <p className="text-sm font-bold text-emerald-800">
                                Você está devolvendo {selectedBookCount} livro(s) de {selectedLoansForReturn.length} pessoa(s).
                            </p>
                            <p className="text-xs text-emerald-600 mt-1">
                                Confira a lista abaixo antes de confirmar. Esta ação não pode ser desfeita.
                            </p>
                        </div>

                        <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-1 custom-scrollbar">
                            {selectedLoansForReturn.map(({ loan, bookIds }) => (
                                <div key={loan.id} className="border border-gray-100 rounded-xl overflow-hidden">
                                    <div className="flex items-start sm:items-center justify-between gap-3 px-3 py-2 bg-gray-50">
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-gray-800 break-words leading-snug">{loan.personName}</p>
                                            <p className="text-[10px] text-gray-400 font-bold uppercase break-words">
                                                {loan.personMatricula || 'Matrícula não informada'}
                                            </p>
                                        </div>
                                        <span className="shrink-0 text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                            {bookIds.length} livro(s)
                                        </span>
                                    </div>
                                    <ul className="px-3 py-2 space-y-1">
                                        {loan.books.filter(b => bookIds.includes(b.id)).map(book => (
                                            <li key={book.id} className="flex items-start gap-2 text-xs text-gray-600">
                                                <BookIcon size={12} className="text-emerald-500 shrink-0 mt-0.5" />
                                                <span className="min-w-0 flex-1 break-words leading-snug">{book.title}</span>
                                                <span className="text-[10px] text-gray-400 shrink-0">#{book.code || 'S/C'}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>

                        <div className="pt-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 border-t">
                            <button
                                type="button"
                                onClick={closeBatchReturnModal}
                                disabled={isBatchReturning}
                                className="px-5 py-2.5 sm:py-2 text-gray-500 font-bold text-[11px] uppercase tracking-wider hover:bg-gray-100 rounded-xl transition-colors disabled:opacity-50 border border-gray-200 sm:border-0"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleBatchReturn}
                                disabled={isBatchReturning || selectedBookCount === 0}
                                className="px-6 py-2.5 sm:py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                            >
                                {isBatchReturning ? (
                                    <><Loader2 className="animate-spin" size={18} /> Devolvendo...</>
                                ) : (
                                    <><Undo2 size={18} /> Confirmar devolução ({selectedBookCount})</>
                                )}
                            </button>
                        </div>
                    </div>
                )}

                {batchPhase === 'processing' && (
                    <div className="space-y-5" role="status" aria-live="polite">
                        <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-bold text-emerald-800 flex items-center gap-2 min-w-0">
                                    <Loader2 className="animate-spin shrink-0" size={16} />
                                    <span className="break-words">
                                        {batchIsRefreshing
                                            ? 'Atualizando a lista de empréstimos…'
                                            : batchSavingPerson
                                                ? `Registrando devolução de ${batchSavingPerson}…`
                                                : 'Registrando devolução…'}
                                    </span>
                                </p>
                                <span className="shrink-0 text-xs font-black text-emerald-700">
                                    {batchAttemptedCount} de {batchItems.length}
                                </span>
                            </div>
                            <div className="h-2 rounded-full bg-emerald-100 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                                    style={{ width: `${batchPercent}%` }}
                                />
                            </div>
                            <p className="text-[11px] text-emerald-700/80 font-medium">
                                {batchPercent}% concluído — aguarde, não feche esta janela.
                            </p>
                        </div>

                        <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-1 custom-scrollbar">
                            {batchItems.map(({ loan, bookIds }) => {
                                const status = batchLoanStatus[loan.id] || 'pending';
                                return (
                                    <div
                                        key={loan.id}
                                        className={`border rounded-xl overflow-hidden transition-colors ${status === 'error'
                                            ? 'border-red-200'
                                            : status === 'done'
                                                ? 'border-emerald-200'
                                                : status === 'saving'
                                                    ? 'border-emerald-300'
                                                    : 'border-gray-100'
                                            }`}
                                    >
                                        <div className="flex items-start sm:items-center justify-between gap-3 px-3 py-2 bg-gray-50">
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-gray-800 break-words leading-snug">{loan.personName}</p>
                                                <p className="text-[10px] text-gray-400 font-bold uppercase break-words">
                                                    {loan.personMatricula || 'Matrícula não informada'}
                                                </p>
                                            </div>
                                            {status === 'pending' && (
                                                <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-black text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                                                    <Clock size={11} /> Na fila
                                                </span>
                                            )}
                                            {status === 'saving' && (
                                                <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                                    <Loader2 className="animate-spin" size={11} /> Registrando...
                                                </span>
                                            )}
                                            {status === 'done' && (
                                                <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                                    <CheckCircle size={11} /> Devolvido
                                                </span>
                                            )}
                                            {status === 'error' && (
                                                <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-black text-red-700 bg-red-100 px-2 py-0.5 rounded-full">
                                                    <X size={11} /> Falhou
                                                </span>
                                            )}
                                        </div>
                                        <ul className="px-3 py-2 space-y-1">
                                            {loan.books.filter(b => bookIds.includes(b.id)).map(book => (
                                                <li key={book.id} className="flex items-start gap-2 text-xs text-gray-600">
                                                    <BookIcon size={12} className={`shrink-0 mt-0.5 ${status === 'done' ? 'text-emerald-500' : status === 'error' ? 'text-red-400' : 'text-gray-300'}`} />
                                                    <span className="min-w-0 flex-1 break-words leading-snug">{book.title}</span>
                                                    <span className="text-[10px] text-gray-400 shrink-0">#{book.code || 'S/C'}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                );
                            })}
                        </div>

                        <p className="text-[11px] text-gray-400 px-1">
                            Cada pessoa é confirmada individualmente na lista acima. Os itens já devolvidos saem da seleção; os que falharem continuam marcados.
                        </p>
                    </div>
                )}

                {(batchPhase === 'done' || batchPhase === 'error') && batchSummary && (
                    <div className="space-y-5">
                        {batchPhase === 'done' ? (
                            <div className="flex flex-col items-center text-center gap-2 bg-emerald-50 border border-emerald-100 rounded-xl p-6">
                                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                                    <CheckCircle size={28} />
                                </div>
                                <p className="text-base font-black text-emerald-800">Devolução concluída!</p>
                                <p className="text-sm text-emerald-700 font-medium">
                                    {batchSummary.books} livro(s) devolvido(s) para {batchSummary.people} pessoa(s).
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="flex flex-col items-center text-center gap-2 bg-red-50 border border-red-100 rounded-xl p-5">
                                    <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
                                        <X size={28} />
                                    </div>
                                    <p className="text-base font-black text-red-800">
                                        {batchSummary.people === 0
                                            ? 'Nenhuma devolução registrada'
                                            : 'Devolução parcialmente concluída'}
                                    </p>
                                    <p className="text-sm text-red-700 font-medium">
                                        {batchSummary.books} livro(s) devolvido(s) para {batchSummary.people} pessoa(s).
                                        {batchSummary.people > 0 && ' Algumas pessoas não puderam ser devolvidas.'}
                                    </p>
                                </div>
                                <div className="border border-red-100 rounded-xl overflow-hidden">
                                    <p className="px-3 py-2 bg-red-50 text-[10px] font-black uppercase tracking-wider text-red-600">
                                        Falharam — continuam marcadas para nova tentativa
                                    </p>
                                    <ul className="divide-y divide-red-50">
                                        {batchSummary.failed.map(item => (
                                            <li key={item.loanId} className="px-3 py-2 text-xs text-gray-600 flex items-start gap-2">
                                                <X size={12} className="text-red-500 shrink-0 mt-0.5" />
                                                <div className="min-w-0">
                                                    <p className="font-bold text-gray-800 break-words">{item.personName}</p>
                                                    <p className="text-[11px] text-red-500 break-words">{item.message}</p>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        )}

                        <div className="pt-4 flex justify-end border-t">
                            <button
                                type="button"
                                onClick={closeBatchReturnModal}
                                className="px-6 py-2.5 sm:py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-bold flex items-center justify-center gap-2 transition-colors"
                            >
                                <CheckCircle size={18} /> Concluir
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Loan Detail Modal */}
            <Modal
                isOpen={!!viewingLoan}
                onClose={() => {
                    if (viewingLoan && deletingLoanIds.has(viewingLoan.id)) return;
                    setViewingLoan(null);
                    setExpandedBookIdInModal(null);
                }}
                title="Detalhes do Empréstimo"
            >
                {viewingLoan && (() => {
                    const isDeletingViewingLoan = deletingLoanIds.has(viewingLoan.id);
                    return (
                    <div className="space-y-6 max-h-[80vh] overflow-y-auto pr-2 custom-scrollbar">
                        {isDeletingViewingLoan && (
                            <div
                                role="status"
                                aria-live="polite"
                                className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-xs font-bold"
                            >
                                <Loader2 className="animate-spin shrink-0 mt-0.5" size={16} />
                                <span className="break-words">
                                    Excluindo empréstimo de {viewingLoan.personName}… aguarde, não feche esta janela.
                                </span>
                            </div>
                        )}
                        {/* Student Info */}
                        <div className="flex items-start sm:items-center gap-3 sm:gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-ifrn-green/10 text-ifrn-green rounded-full flex items-center justify-center shrink-0">
                                <UserIcon size={22} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-bold text-gray-800 text-base sm:text-lg break-words leading-snug">{viewingLoan.personName}</h3>
                                <p className="text-sm text-gray-500 font-medium break-words">Matrícula: {viewingLoan.personMatricula || 'Não informada'}</p>
                                {viewingLoan.setor_id && (
                                    <p className="text-xs text-gray-400 font-medium mt-1 break-words">Setor: {setores.find(s => s.id === viewingLoan.setor_id)?.name || '---'}</p>
                                )}
                            </div>
                        </div>

                        {/* Observation */}
                        {viewingLoan.observation && (
                            <div className="space-y-2">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                    <FileText size={14} /> Observação
                                </p>
                                <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 italic text-sm text-gray-600">
                                    "{viewingLoan.observation}"
                                </div>
                            </div>
                        )}

                        {/* Books Details */}
                        <div className="space-y-3">
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                <BookIcon size={14} /> Livros e Movimentações por Item
                            </p>
                            <div className="space-y-3">
                                {viewingLoan.books.map(book => {
                                    const isMP = book.code?.endsWith('MP');
                                    const isExpanded = expandedBookIdInModal === book.id;
                                    return (
                                        <div key={book.id} className={`overflow-hidden rounded-2xl border transition-all ${book.status === 'Devolvido' ? 'bg-white border-gray-100' : isMP ? 'bg-orange-50/50 border-orange-100' : 'bg-white border-gray-100'} shadow-sm`}>
                                            <div 
                                                className={`p-4 cursor-pointer hover:bg-gray-50/50 transition-colors ${isExpanded ? 'bg-gray-50/30' : ''}`}
                                                onClick={() => setExpandedBookIdInModal(isExpanded ? null : book.id)}
                                            >
                                                <div className="flex justify-between items-start sm:items-center gap-3">
                                                    <div className="flex-1 min-w-0">
                                                        <h4 className={`font-bold text-sm sm:text-base break-words leading-snug ${isMP && book.status !== 'Devolvido' ? 'text-orange-900' : 'text-gray-800'}`}>
                                                            {book.title}
                                                            {isMP && (
                                                                <span className="ml-2 text-[8px] bg-orange-200 text-orange-900 px-1.5 py-0.5 rounded font-black uppercase tracking-tighter align-middle">MP</span>
                                                            )}
                                                        </h4>
                                                        <p className="text-[10px] text-gray-400 font-bold uppercase mt-1 break-words">
                                                            CÓD: <span className={isMP && book.status !== 'Devolvido' ? 'text-orange-700' : 'text-gray-600'}>{book.code || '---'}</span> • SÉRIE: <span className={isMP && book.status !== 'Devolvido' ? 'text-orange-700' : 'text-gray-600'}>{book.series || '---'}</span>
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2 sm:gap-3 ml-1 sm:ml-4 shrink-0">
                                                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${book.status === 'Devolvido' ? 'bg-emerald-100 text-emerald-700' : isMP ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                                                            {book.status}
                                                        </span>
                                                        <span className="text-gray-400">
                                                            {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Book Specific Loan Details (Expandable) */}
                                                {isExpanded && (
                                                    <div className="mt-4 pt-4 border-t border-gray-100/50 animate-in fade-in slide-in-from-top-2 duration-200">
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            <div className="p-2.5 bg-gray-50/50 rounded-xl border border-gray-100">
                                                                <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-1">Empréstimo</p>
                                                                <p className="text-[11px] font-bold text-gray-700">
                                                                    {(book.loanDate || viewingLoan.loanDate) ? new Date(book.loanDate || viewingLoan.loanDate).toLocaleDateString('pt-BR') : '---'} às {(book.loanDate || viewingLoan.loanDate) ? new Date(book.loanDate || viewingLoan.loanDate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '---'}
                                                                </p>
                                                                <p className="text-[9px] text-gray-400 mt-1 uppercase break-words">Por: <span className="font-bold text-gray-600">{book.loanedBy || viewingLoan.loanedBy}</span></p>
                                                            </div>

                                                            {book.status === 'Devolvido' && book.returnDate ? (
                                                                <div className="p-2.5 bg-emerald-50/30 rounded-xl border border-emerald-100">
                                                                    <p className="text-[9px] text-emerald-400 font-bold uppercase tracking-wider mb-1">Devolução</p>
                                                                    <p className="text-[11px] font-bold text-emerald-700">
                                                                        {new Date(book.returnDate || viewingLoan.returnDate || '').toLocaleDateString('pt-BR')} às {new Date(book.returnDate || viewingLoan.returnDate || '').toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                                                    </p>
                                                                    <p className="text-[9px] text-emerald-500 mt-1 uppercase break-words">Para: <span className="font-bold text-emerald-600">{book.returnedBy || '---'}</span></p>
                                                                </div>
                                                            ) : (
                                                                <div className="p-2.5 bg-gray-50/50 rounded-xl border border-gray-100 flex items-center justify-center border-dashed">
                                                                    <p className="text-[9px] text-gray-300 font-black uppercase italic tracking-widest">Em aberto</p>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Book Observation View/Edit */}
                                                        <div className="mt-3 p-3 bg-amber-50/50 rounded-xl border border-amber-100">
                                                            <div className="flex justify-between items-center mb-1.5">
                                                                <p className="text-[9px] text-amber-600 font-bold uppercase tracking-wider flex items-center gap-1">
                                                                    <FileText size={10} /> Observação do Item
                                                                </p>
                                                                {editingBookObs?.bookId !== book.id && (
                                                                    <button 
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setEditingBookObs({ loanId: viewingLoan.id, bookId: book.id, value: book.observation || '' });
                                                                        }}
                                                                        className="text-[9px] font-black uppercase text-amber-700 hover:underline"
                                                                    >
                                                                        {book.observation ? 'Editar' : 'Adicionar'}
                                                                    </button>
                                                                )}
                                                            </div>
                                                            
                                                            {editingBookObs?.bookId === book.id ? (
                                                                <div className="space-y-2" onClick={e => e.stopPropagation()}>
                                                                    <textarea 
                                                                        className="w-full p-2 text-xs border border-amber-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none h-16 resize-none bg-white"
                                                                        value={editingBookObs.value}
                                                                        onChange={e => setEditingBookObs({ ...editingBookObs, value: e.target.value })}
                                                                        placeholder="Ex: Aluno perdeu exemplar anterior..."
                                                                        autoFocus
                                                                    />
                                                                    <div className="flex justify-end gap-2">
                                                                        <button 
                                                                            onClick={() => setEditingBookObs(null)}
                                                                            className="px-2 py-1 text-[10px] text-gray-500 font-bold hover:bg-gray-100 rounded"
                                                                        >
                                                                            Cancelar
                                                                        </button>
                                                                        <button 
                                                                            onClick={() => handleSaveBookObservation(viewingLoan.id, book.id, editingBookObs.value)}
                                                                            className="px-3 py-1 bg-amber-600 text-white text-[10px] font-bold rounded hover:bg-amber-700 transition-colors"
                                                                        >
                                                                            Salvar
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <p className={`text-xs ${book.observation ? 'text-amber-900 italic' : 'text-amber-400 font-medium'}`}>
                                                                    {book.observation ? `"${book.observation}"` : 'Nenhuma observação específica para este exemplar.'}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="pt-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
                            {canDeleteLoan(viewingLoan) && (
                                <button
                                    onClick={() => handleDeleteLoan(viewingLoan)}
                                    disabled={isDeletingViewingLoan}
                                    className="px-5 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait disabled:hover:bg-red-50"
                                >
                                    {isDeletingViewingLoan ? (
                                        <>
                                            <Loader2 className="animate-spin shrink-0" size={16} />
                                            Excluindo empréstimo...
                                        </>
                                    ) : (
                                        <>
                                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                                            Excluir empréstimo
                                        </>
                                    )}
                                </button>
                            )}
                            <button
                                onClick={() => setViewingLoan(null)}
                                disabled={isDeletingViewingLoan}
                                className="px-8 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-gray-100"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                    );
                })()}
            </Modal>


        </div>
    );
};

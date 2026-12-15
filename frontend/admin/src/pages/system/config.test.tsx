import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  deleteDictionaryItemApi: vi.fn(),
  deleteDictionaryTypeApi: vi.fn(),
  listConfigsApi: vi.fn(),
  listDictionaryTypesApi: vi.fn(),
  listDictionaryItemsApi: vi.fn(),
  listResourceApi: vi.fn(),
  sendTestMailApi: vi.fn(),
  setDefaultMailConfigApi: vi.fn(),
  testMailConfigApi: vi.fn(),
  updateConfigApi: vi.fn(),
  updateDictionaryItemApi: vi.fn(),
}));

const routerMocks = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
  setSearchParams: vi.fn(),
}));
vi.mock('react-router-dom', () => ({
  useSearchParams: () => [routerMocks.searchParams, routerMocks.setSearchParams],
}));

vi.mock('@/api/system', () => ({
  createDictionaryItemApi: vi.fn(),
  createDictionaryTypeApi: vi.fn(),
  createResourceApi: vi.fn(),
  deleteDictionaryItemApi: apiMocks.deleteDictionaryItemApi,
  deleteDictionaryTypeApi: apiMocks.deleteDictionaryTypeApi,
  deleteResourceApi: vi.fn(),
  getResourceApi: vi.fn(),
  listConfigsApi: apiMocks.listConfigsApi,
  listDictionaryItemsApi: apiMocks.listDictionaryItemsApi,
  listDictionaryTypesApi: apiMocks.listDictionaryTypesApi,
  listResourceApi: apiMocks.listResourceApi,
  sendTestMailApi: apiMocks.sendTestMailApi,
  setDefaultMailConfigApi: apiMocks.setDefaultMailConfigApi,
  testMailConfigApi: apiMocks.testMailConfigApi,
  updateConfigApi: apiMocks.updateConfigApi,
  updateDictionaryItemApi: apiMocks.updateDictionaryItemApi,
  updateDictionaryTypeApi: vi.fn(),
  updateResourceApi: vi.fn(),
  updateResourceEnabledApi: vi.fn(),
  updateResourceStatusApi: vi.fn(),
}));
vi.mock('@/stores/access', () => ({ hasAccessByCodes: () => true }));

const preferencesState = {
  preferences: {
    custom: { defaultTableSize: 20, enableFormFullscreen: false },
  },
};
vi.mock('@/stores/preferences', () => ({
  usePreferencesStore: Object.assign(
    (selector?: (state: typeof preferencesState) => unknown) => (selector ? selector(preferencesState) : preferencesState),
    { getState: () => preferencesState },
  ),
}));
class ResizeObserverMock {
  disconnect() {}
  observe() {}
  unobserve() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock);
vi.mock('@/components/TablePanel', () => ({
  TablePanel: ({ columns, dataSource }: { columns: Array<{ dataIndex?: string; render?: (value: unknown, row: Record<string, unknown>, index: number) => React.ReactNode }>; dataSource: Array<Record<string, unknown>> }) => <div>{dataSource.map((row, rowIndex) => <div key={String(row.id)}>{columns.map((column, index) => <div key={column.dataIndex || index}>{column.render ? column.render(column.dataIndex ? row[column.dataIndex] : undefined, row, rowIndex) : String(column.dataIndex ? row[column.dataIndex] ?? '' : '')}</div>)}</div>)}</div>,
}));
vi.mock('@/components/Page', () => ({ Page: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

import { ConfigPage } from './config';

describe('ConfigPage form layout', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const configRows = [
    { id: 1, group: 'security', name: '邀请成员链接有效期', key: 'security.inviteTtlHours', value: '72', valueType: 'number', remark: '邀请链接有效小时数' },
    { id: 2, group: 'security', name: '租户计划清除期', key: 'system.scheduledPurgeDays', value: '30', valueType: 'number' },
    { id: 3, group: 'security', name: '登录密码最小长度', key: 'security.password.minLength', value: '8', valueType: 'number' },
  ];

  beforeEach(() => {
    routerMocks.searchParams = new URLSearchParams();
    apiMocks.listConfigsApi.mockImplementation(async (group?: string) =>
      group === 'security' ? configRows : [],
    );
  });

  it('renders security policy fields and saves only edited values on submit', async () => {
    apiMocks.updateConfigApi.mockResolvedValue(undefined);

    render(<StrictMode><ConfigPage /></StrictMode>);

    await screen.findByText('网站配置');
    // Basic site identity moved to 租户设置; 网站配置 only shows 安全策略.
    expect(screen.queryByText('基础设置')).not.toBeInTheDocument();
    expect(await screen.findByText('安全策略')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '字段说明' })).not.toBeInTheDocument();

    const inviteField = await screen.findByLabelText('邀请成员链接有效期');
    expect(inviteField.closest('.ant-input-number')).toHaveTextContent('小时');
    expect(screen.getByText('范围为 1-720')).toBeInTheDocument();
    expect(screen.getByText('范围为 1-730')).toBeInTheDocument();
    fireEvent.change(inviteField, { target: { value: '48' } });
    fireEvent.change(screen.getByLabelText('租户计划清除期'), { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(apiMocks.updateConfigApi).toHaveBeenCalledWith('security.inviteTtlHours', '48'));
    expect(apiMocks.updateConfigApi).toHaveBeenCalledWith('system.scheduledPurgeDays', '14');
    // 未改动的字段不应提交
    expect(apiMocks.updateConfigApi).not.toHaveBeenCalledWith('security.password.minLength', expect.anything());
  });

  it('renders the captcha style as a read-only dropdown and saves the chosen value', async () => {
    apiMocks.updateConfigApi.mockResolvedValue(undefined);
    apiMocks.listConfigsApi.mockImplementation(async (group?: string) =>
      group === 'security'
        ? [{ id: 9, group: 'security', name: '登录验证码样式', key: 'security.captcha.type', value: '1', valueType: 'number' }]
        : [],
    );

    render(<StrictMode><ConfigPage /></StrictMode>);
    // 安全策略 now lives inside the 网站配置 tab; no separate 安全配置 tab.
    expect(screen.queryByText('安全配置')).not.toBeInTheDocument();
    expect(await screen.findByText('安全策略')).toBeInTheDocument();

    const combo = await screen.findByRole('combobox', { name: '登录验证码样式' });
    // 只读下拉：不显示搜索框，选项只能从固定列表里挑。
    expect(combo.closest('.ant-select')).not.toHaveClass('ant-select-show-search');
    expect(document.querySelectorAll('.ant-segmented')).toHaveLength(0);
    fireEvent.mouseDown(combo);
    const off = await screen.findByText('关闭验证', { selector: '.ant-select-item-option-content' });
    fireEvent.click(off);
    fireEvent.click(screen.getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(apiMocks.updateConfigApi).toHaveBeenCalledWith('security.captcha.type', '0'));
  });

  it('renders the mail tab as entity configs instead of mail.* key-values', async () => {
    apiMocks.listResourceApi.mockResolvedValue([
      {
        id: 1,
        name: '主 SMTP',
        smtpHost: 'smtp.example.com',
        smtpPort: 465,
        encryption: 'tls',
        username: 'noreply@example.com',
        password: 'smtp-secret',
        testTo: 'admin@example.com',
        isDefault: true,
        enabled: true,
      },
    ]);
    apiMocks.testMailConfigApi.mockResolvedValue({ success: true });

    render(<StrictMode><ConfigPage /></StrictMode>);
    fireEvent.click(await screen.findByText('邮件配置'));

    expect(await screen.findByText('主 SMTP')).toBeInTheDocument();
    expect(apiMocks.listConfigsApi).not.toHaveBeenCalledWith('mail');
    expect(screen.queryByLabelText('SMTP 服务器')).not.toBeInTheDocument();
    await waitFor(() => expect(routerMocks.setSearchParams).toHaveBeenCalled());
    const nextParams = routerMocks.setSearchParams.mock.calls[0][0] as URLSearchParams;
    expect(nextParams.get('tab')).toBe('mail');

    fireEvent.click(screen.getByRole('button', { name: '测试邮件' }));
    await waitFor(() => expect(apiMocks.testMailConfigApi).toHaveBeenCalledWith(1, 'admin@example.com'));
  });

  it('restores the selected tab from the URL instead of falling back to 网站配置', async () => {
    routerMocks.searchParams = new URLSearchParams('tab=mail');
    apiMocks.listResourceApi.mockResolvedValue([
      { id: 7, name: '持久化的 SMTP', smtpHost: 'smtp.example.com', smtpPort: 465, enabled: true },
    ]);

    render(<StrictMode><ConfigPage /></StrictMode>);

    expect(await screen.findByText('持久化的 SMTP')).toBeInTheDocument();
    expect(screen.queryByText('安全策略')).not.toBeInTheDocument();
  });

});

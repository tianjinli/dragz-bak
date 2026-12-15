import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  deleteDictionaryItemApi: vi.fn(),
  deleteDictionaryTypeApi: vi.fn(),
  listConfigsApi: vi.fn(),
  listDictionaryTypesApi: vi.fn(),
  listDictionaryItemsApi: vi.fn(),
  sendTestMailApi: vi.fn(),
  updateConfigApi: vi.fn(),
  updateDictionaryItemApi: vi.fn(),
}));

vi.mock('@/api/system', () => ({
  createDictionaryItemApi: vi.fn(),
  createDictionaryTypeApi: vi.fn(),
  createResourceApi: vi.fn(),
  deleteDictionaryItemApi: apiMocks.deleteDictionaryItemApi,
  deleteDictionaryTypeApi: apiMocks.deleteDictionaryTypeApi,
  deleteResourceApi: vi.fn(),
  listConfigsApi: apiMocks.listConfigsApi,
  listDictionaryItemsApi: apiMocks.listDictionaryItemsApi,
  listDictionaryTypesApi: apiMocks.listDictionaryTypesApi,
  listResourceApi: vi.fn(),
  sendTestMailApi: apiMocks.sendTestMailApi,
  updateConfigApi: apiMocks.updateConfigApi,
  updateDictionaryItemApi: apiMocks.updateDictionaryItemApi,
  updateDictionaryTypeApi: vi.fn(),
  updateResourceApi: vi.fn(),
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

import i18n from '@/i18n';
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

  it('blocks save and shows an error when a required mail field is cleared', async () => {
    apiMocks.listConfigsApi.mockImplementation(async (group?: string) =>
      group === 'mail'
        ? [
            { id: 2, group: 'mail', name: 'SMTP 服务器', key: 'mail.smtp.host', value: 'smtp.example.com', valueType: 'string' },
          ]
        : [],
    );

    render(<StrictMode><ConfigPage /></StrictMode>);
    fireEvent.click(await screen.findByText('邮件配置'));

    const host = await screen.findByLabelText('SMTP 服务器');
    fireEvent.change(host, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('请输入SMTP 服务器'));
    expect(apiMocks.updateConfigApi).not.toHaveBeenCalled();
  });

  it('renders the mail tab without toggles/tips and derives the port from encryption', async () => {
    apiMocks.updateConfigApi.mockResolvedValue(undefined);
    apiMocks.sendTestMailApi.mockResolvedValue({ success: true });
    apiMocks.listConfigsApi.mockImplementation(async (group?: string) =>
      group === 'mail'
        ? [
            { id: 1, group: 'mail', name: '启用邮件服务', key: 'mail.smtp.enabled', value: 'false', valueType: 'boolean', remark: '旧开关' },
            { id: 2, group: 'mail', name: 'SMTP 服务器', key: 'mail.smtp.host', value: 'smtp.example.com', valueType: 'string', remark: '帮助说明' },
            { id: 3, group: 'mail', name: 'SMTP 端口', key: 'mail.smtp.port', value: '465', valueType: 'number' },
            { id: 4, group: 'mail', name: '加密方式', key: 'mail.smtp.encryption', value: 'tls', valueType: 'string' },
            { id: 5, group: 'mail', name: 'SMTP 账号', key: 'mail.smtp.username', value: 'noreply@example.com', valueType: 'string' },
            { id: 6, group: 'mail', name: 'SMTP 密码', key: 'mail.smtp.password', value: '********', valueType: 'string', isSecret: true },
            { id: 9, group: 'mail', name: '邀请链接域名', key: 'mail.invite.baseUrl', value: 'https://admin.example.com', valueType: 'string' },
            { id: 10, group: 'mail', name: '测试邮箱', key: 'mail.smtp.testTo', value: 'admin@example.com', valueType: 'string' },
          ]
        : [],
    );

    const { container } = render(<StrictMode><ConfigPage /></StrictMode>);
    fireEvent.click(await screen.findByText('邮件配置'));

    const host = await screen.findByLabelText('SMTP 服务器');
    expect(host).toHaveValue('smtp.example.com');
    expect(host).not.toHaveAttribute('placeholder');
    expect(host.closest('.config-form-field')?.querySelector('.config-form-extra')).toHaveTextContent(
      '例如 smtp.exmail.qq.com',
    );
    const password = screen.getByLabelText('SMTP 密码');
    expect(password).toHaveValue('********');
    expect(password.closest('.config-form-field')?.querySelector('.config-form-extra')).toHaveTextContent(
      '非邮箱登录密码，留空表示不修改',
    );
    expect(password.closest('.ant-input-affix-wrapper')?.querySelector('.ant-input-password-icon')).toBeNull();
    const username = screen.getByLabelText('SMTP 账号');
    expect(username).not.toHaveAttribute('placeholder');
    expect(username.closest('.config-form-field')?.querySelector('.config-form-extra')).toHaveTextContent(
      '例如 noreply@example.com',
    );
    expect(screen.queryByLabelText('发件人邮箱')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('发件人名称')).not.toBeInTheDocument();
    const testTo = screen.getByLabelText('测试邮箱');
    expect(testTo).toHaveValue('admin@example.com');
    expect(testTo).not.toHaveAttribute('placeholder');
    expect(testTo.closest('.config-form-field')?.querySelector('.config-form-extra')).toHaveTextContent(
      '例如 admin@example.com',
    );
    expect(testTo.closest('.config-form-field')?.querySelector('label')).not.toHaveTextContent('*');
    const testButton = screen.getByRole('button', { name: '发送测试邮件' });
    expect(testTo.closest('.ant-input-affix-wrapper')).toContainElement(testButton);
    // 未保存的服务器地址也要用于本次测试连接。
    fireEvent.change(host, { target: { value: 'smtp.new.example.com' } });
    fireEvent.click(testButton);
    await waitFor(() => expect(apiMocks.sendTestMailApi).toHaveBeenCalledWith({
      to: 'admin@example.com',
      host: 'smtp.new.example.com',
      port: '465',
      encryption: 'tls',
      username: 'noreply@example.com',
      password: '********',
    }));

    // 加密方式排在第一行并独占整行。
    const fields = [...container.querySelectorAll('.config-form-field')];
    expect(fields[0]).toHaveTextContent('加密方式');
    expect(fields[0]).toHaveClass('config-form-field--wide');

    // 旧开关和邀请链接域名不再渲染；邮件字段不显示帮助图标。
    expect(screen.queryByText('启用邮件服务')).not.toBeInTheDocument();
    expect(screen.queryByText('邀请链接域名')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '字段说明' })).not.toBeInTheDocument();
    expect(screen.queryByText('不加密')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('STARTTLS'));
    expect(screen.getByLabelText('SMTP 端口')).toHaveValue('587');

    // 掩码密码点击即清空，避免新密码追加在星号后面。
    fireEvent.click(password);
    expect(password).toHaveValue('');
    expect(password.closest('.ant-input-affix-wrapper')?.querySelector('.ant-input-password-icon')).toBeNull();
    // 输入真实密码后恢复查看图标。
    fireEvent.change(password, { target: { value: 'new-secret' } });
    expect(password.closest('.ant-input-affix-wrapper')?.querySelector('.ant-input-password-icon')).not.toBeNull();
    fireEvent.change(password, { target: { value: '' } });
    // 保存前恢复掩码密文，满足必填校验且不应当作新密码提交。
    fireEvent.change(password, { target: { value: '********' } });

    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }));

    await waitFor(() => expect(apiMocks.updateConfigApi).toHaveBeenCalledWith('mail.smtp.encryption', 'starttls'));
    expect(apiMocks.updateConfigApi).toHaveBeenCalledWith('mail.smtp.port', '587');
    // 未改动的密文密码不应提交。
    expect(apiMocks.updateConfigApi).not.toHaveBeenCalledWith('mail.smtp.password', expect.anything());
  });

});

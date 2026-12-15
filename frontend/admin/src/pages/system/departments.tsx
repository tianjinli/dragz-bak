import { Plus } from "lucide-react";
import {
  selectableTreeRows,
  type SelectOption,
} from "@/components/ResourceCrudPage";
import {
  listDepartmentsApi,
  listUsersApi,
} from "@/api/system";
import i18n from "@/i18n";
import type { ResourceRecord } from "@/api/system";
import {
  createdAtColumn,
  enabledField,
  resource,
  sortField,
} from "./resource-page";

function departmentPathIds(department: ResourceRecord | null): number[] {
  if (!department) return [];
  const ids = String(department.ancestors || "")
    .split(",")
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id) && id > 0);
  ids.push(Number(department.id));
  return Array.from(new Set(ids));
}
async function resolveLeaderDepartmentIds(
  editing: ResourceRecord | null,
  parentId: unknown,
) {
  if (editing) return departmentPathIds(editing).reverse();
  const selectedParentId = Number(parentId || 0);
  if (!selectedParentId) return [];
  const departments = await listDepartmentsApi();
  const parent =
    departments.find((item) => Number(item.id) === selectedParentId) || null;
  return departmentPathIds(parent).reverse();
}
function currentLeaderDepartmentId(
  editing: ResourceRecord | null,
  parentId: unknown,
) {
  return Number(editing?.id || parentId || 0);
}
export const DepartmentPage = resource(() => ({
  title: i18n.t("system.org.department"),
  endpoint: "/system/departments",
  code: "system:department",
  columns: [
    {
      title: i18n.t("system.org.departmentName"),
      dataIndex: "name",
      width: 220,
      align: "left",
    },
    {
      title: i18n.t("system.org.departmentCode"),
      dataIndex: "code",
      width: 120,
    },
    { title: i18n.t("system.org.leader"), dataIndex: "leaderName", width: 140 },
    { title: i18n.t("common.sort"), dataIndex: "sort", width: 90 },
    { title: i18n.t("common.status"), dataIndex: "enabled", width: 90 },
    {
      title: i18n.t("common.remark"),
      dataIndex: "remark",
      width: 220,
    },
    createdAtColumn(),
  ],
  fields: [
    {
      key: "parentId",
      label: i18n.t("system.org.parentDepartment"),
      type: "tree-select",
      optionLoader: async ({ editing }) =>
        selectableTreeRows(
          await listDepartmentsApi(),
          editing?.parentId ? [Number(editing.parentId)] : [],
        ).map(({ row: item, disabled }) => ({
          label: `${String(item.name)}${disabled ? ` · ${i18n.t("common.disabledOption")}` : ""}`,
          parentId: Number(item.parentId || 0),
          value: item.id,
          disabled,
        })),
    },
    {
      key: "name",
      label: i18n.t("system.org.departmentName"),
      required: true,
    },
    { key: "code", label: i18n.t("system.org.departmentCode"), required: true },
    {
      key: "leaderUserId",
      label: i18n.t("system.org.leader"),
      type: "select",
      allowClear: true,
      optionDependencies: ["parentId"],
      extra: i18n.t("system.org.leaderSearchPlaceholder"),
      remoteSearch: true,
      optionLoader: async ({ editing, keyword, values }) => {
        const departmentIds = await resolveLeaderDepartmentIds(
          editing,
          values.parentId,
        );
        const currentLeaderId = Number(editing?.leaderUserId || 0);
        if (!departmentIds.length)
          return currentLeaderId
            ? [
                {
                  disabled: true,
                  label: `${String(editing?.leaderName || currentLeaderId)} · ${i18n.t("common.disabledOption")}`,
                  value: currentLeaderId,
                },
              ]
            : [];
        const currentDepartmentId = currentLeaderDepartmentId(
          editing,
          values.parentId,
        );
        const results = await Promise.all(
          departmentIds.map((departmentId) =>
            listUsersApi({
              departmentId,
              keyword,
              page: 1,
              pageSize: 500,
              enabled: true,
            }),
          ),
        );
        const users = new Map<number, ResourceRecord>();
        results
          .flatMap((result) => result.items)
          .forEach((item) => users.set(Number(item.id), item));
        const options: SelectOption[] = Array.from(users.values()).map((item) => {
          const username = String(item.username || "");
          const nickname = String(item.nickname || username || item.id);
          const outsideCurrentDepartment =
            Number(item.departmentId || 0) !== currentDepartmentId;
          return {
            className: outsideCurrentDepartment
              ? "department-leader-option-outside-current"
              : undefined,
            label: nickname,
            value: item.id,
          };
        });
        // Current leader missing from the enabled search (disabled or moved):
        // keep the reference visible and greyed so save does not drop it.
        if (currentLeaderId && !users.has(currentLeaderId))
          options.unshift({
            className: undefined,
            disabled: true,
            label: `${String(editing?.leaderName || currentLeaderId)} · ${i18n.t("common.disabledOption")}`,
            value: currentLeaderId,
          });
        return options;
      },
    },
    sortField(),
    enabledField(),
    {
      key: "remark",
      label: i18n.t("common.remark"),
      type: "textarea",
    },
  ],
  options: {
    tree: true,
    cascadeEnabled: true,
    // Disabling a department cascades to its whole subtree server-side, and
    // re-enabling the parent does not restore the children. The confirm names
    // that blast radius before the operator commits.
    statusSwitchConfirm: (record, nextChecked) =>
      nextChecked ? null : i18n.t("system.org.disableCascadeHint", {
        name: String(record.name ?? record.code ?? record.id),
      }),
    rowActions: [
      {
        icon: <Plus size={16} />,
        label: i18n.t("system.org.addChild"),
        createValues: (row: ResourceRecord) => ({ parentId: row.id }),
      },
    ],
    searchMode: "local-submit",
  },
}));

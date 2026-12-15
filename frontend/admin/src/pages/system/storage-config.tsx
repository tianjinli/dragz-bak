import { type ReactNode } from "react";
import { Tag, message } from "antd";
import { PlugZap, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import {
  setDefaultStorageConfigApi,
  testStorageConfigApi,
} from "@/api/system";
import { ResourceCrudPage, isEnabled } from "@/components/ResourceCrudPage";

const BYTES_PER_MB = 1024 * 1024;

function bytesToMb(bytes: unknown) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return 0;
  return Math.max(1, Math.ceil(size / BYTES_PER_MB));
}

function requireWhenStorageType(type: "local" | "s3", label: string) {
  return ({ getFieldValue }: { getFieldValue: (name: string) => unknown }) => [
    {
      validator: async (_: unknown, value: unknown) => {
        if (getFieldValue("storageType") !== type) return;
        if (value == null || String(value).trim() === "") {
          throw new Error(
            i18n.t("system.settings.validation.required", { field: label }),
          );
        }
      },
    },
  ];
}

export function StorageConfigPage({
  headerTabs,
}: {
  headerTabs?: ReactNode;
} = {}) {
  const { t } = useTranslation();
  const storageTypeLabels: Record<string, string> = {
    local: t("system.settings.storage.local"),
    s3: "S3 / MinIO",
  };
  return (
    <ResourceCrudPage
      title={t("system.settings.storage.title")}
      endpoint="/system/storage-configs"
      createCode="system:config:storage"
      updateCode="system:config:storage"
      deleteCode="system:config:storage"
      headerTabs={headerTabs}
      paged={false}
      searchMode="none"
      mapRecordValues={(values) => ({
        ...values,
        maxFileSize: bytesToMb(values.maxFileSize),
      })}
      mapSubmitValues={(values) => ({
        ...values,
        maxFileSize: Number(values.maxFileSize || 0) * BYTES_PER_MB,
      })}
      defaultValues={{
        storageType: "local",
        endpoint: "",
        bucket: "",
        region: "",
        basePath: "./data/uploads",
        publicBaseUrl: "",
        useHttps: true,
        pathStyle: false,
        privateAccess: true,
        maxFileSize: 100,
        allowedExtensions: "",
        isDefault: false,
        enabled: true,
      }}
      columns={[
        {
          title: t("common.name"),
          dataIndex: "name",
          width: 160,
          align: "left",
        },
        {
          title: t("common.type"),
          dataIndex: "storageType",
          width: 120,
          labelMap: storageTypeLabels,
        },
        {
          title: t("system.settings.storage.target"),
          dataIndex: "endpoint",
          width: 220,
          align: "left",
          render: (_value, record) => {
            const type = String(record.storageType || "");
            if (type === "local") return String(record.basePath || "—");
            const endpoint = String(record.endpoint || "");
            const bucket = String(record.bucket || "");
            return [endpoint, bucket].filter(Boolean).join(" / ") || "—";
          },
        },
        {
          title: t("system.settings.storage.maxFile"),
          dataIndex: "maxFileSize",
          width: 110,
          render: (value) => {
            const mb = bytesToMb(value);
            return mb > 0 ? `${mb} MB` : "—";
          },
        },
        {
          title: t("system.settings.common.default"),
          dataIndex: "isDefault",
          width: 100,
          render: (value) =>
            value === true ? (
              <Tag color="blue">{t("system.settings.common.default")}</Tag>
            ) : (
              "—"
            ),
        },
        { title: t("common.status"), dataIndex: "enabled", width: 100 },
      ]}
      fields={[
        { key: "name", label: t("common.name"), required: true },
        {
          key: "storageType",
          label: t("system.settings.storage.storageType"),
          type: "select",
          required: true,
          options: [
            { label: t("system.settings.storage.local"), value: "local" },
            { label: "S3 / MinIO", value: "s3" },
          ],
        },
        {
          key: "basePath",
          label: t("system.settings.storage.path"),
          dependencies: ["storageType"],
          rules: requireWhenStorageType(
            "local",
            t("system.settings.storage.path"),
          ),
          extra: t("system.settings.storage.pathPlaceholder"),
        },
        {
          key: "endpoint",
          label: t("system.settings.storage.endpoint"),
          dependencies: ["storageType"],
          visibleWhen: (get) => get("storageType") === "s3",
          rules: requireWhenStorageType(
            "s3",
            t("system.settings.storage.endpoint"),
          ),
          extra: t("system.settings.storage.endpointPlaceholder"),
        },
        {
          key: "bucket",
          label: t("system.settings.storage.bucket"),
          dependencies: ["storageType"],
          visibleWhen: (get) => get("storageType") === "s3",
          rules: requireWhenStorageType(
            "s3",
            t("system.settings.storage.bucket"),
          ),
        },
        {
          key: "region",
          label: t("system.settings.storage.region"),
          dependencies: ["storageType"],
          visibleWhen: (get) => get("storageType") === "s3",
          extra: t("system.settings.storage.optional"),
        },
        {
          key: "accessKey",
          label: t("system.settings.storage.accessKey"),
          type: "password",
          dependencies: ["storageType"],
          visibleWhen: (get) => get("storageType") === "s3",
          extra: t("system.settings.common.keepUnchanged"),
          rules: ({ editing, getFieldValue }) => [
            {
              validator: async (_rule, value) => {
                if (getFieldValue("storageType") !== "s3") return;
                if (!editing && (!value || String(value).trim() === "")) {
                  throw new Error(
                    t("system.settings.validation.accessKeyRequired"),
                  );
                }
              },
            },
          ],
        },
        {
          key: "secretKey",
          label: t("system.settings.storage.secretKey"),
          type: "password",
          dependencies: ["storageType"],
          visibleWhen: (get) => get("storageType") === "s3",
          extra: t("system.settings.common.keepUnchanged"),
          rules: ({ editing, getFieldValue }) => [
            {
              validator: async (_rule, value) => {
                if (getFieldValue("storageType") !== "s3") return;
                if (!editing && (!value || String(value).trim() === "")) {
                  throw new Error(
                    t("system.settings.validation.secretKeyRequired"),
                  );
                }
              },
            },
          ],
        },
        {
          key: "publicBaseUrl",
          label: t("system.settings.storage.publicBaseUrl"),
        },
        {
          key: "useHttps",
          label: t("system.settings.storage.useHttps"),
          type: "switch",
          switchDescriptionOn: t("system.settings.storage.useHttpsOn"),
          switchDescriptionOff: t("system.settings.storage.useHttpsOff"),
        },
        {
          key: "pathStyle",
          label: t("system.settings.storage.pathStyle"),
          type: "switch",
          dependencies: ["storageType"],
          visibleWhen: (get) => get("storageType") === "s3",
          extra: t("system.settings.storage.pathStyleHint"),
        },
        {
          key: "privateAccess",
          label: t("system.settings.storage.privateAccess"),
          type: "switch",
          switchDescriptionOn: t("system.settings.storage.privateAccessOn"),
          switchDescriptionOff: t("system.settings.storage.privateAccessOff"),
        },
        {
          key: "maxFileSize",
          label: t("system.settings.storage.maxFileSizeMb"),
          type: "number",
          required: true,
        },
        {
          key: "allowedExtensions",
          label: t("system.settings.storage.allowedExtensions"),
          extra: t("system.settings.storage.allowedExtensionsPlaceholder"),
        },
        {
          key: "isDefault",
          label: t("system.settings.storage.setDefault"),
          listOnly: true,
          type: "switch",
        },
        {
          key: "enabled",
          label: t("common.status"),
          listOnly: true,
          type: "switch",
        },
      ]}
      rowActions={[
        {
          icon: <Star size={16} />,
          label: t("system.settings.storage.setDefault"),
          hidden: (row) => row.isDefault === true,
          disabled: (row) => !isEnabled(row.enabled),
          onClick: async (row) => {
            await setDefaultStorageConfigApi(Number(row.id));
          },
        },
        {
          icon: <PlugZap size={16} />,
          label: t("system.settings.storage.testConnection"),
          reload: false,
          onClick: async (row) => {
            await testStorageConfigApi(row.id);
            void message.success(t("system.settings.storage.testSuccess"));
          },
        },
      ]}
    />
  );
}

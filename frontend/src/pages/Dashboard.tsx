import React, { useEffect, useState } from 'react';
import { useQuery, useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { List, Card, Badge, Button, Spin, Input, Select, Space, Empty } from 'antd';
import { SortAscendingOutlined, SortDescendingOutlined } from '@ant-design/icons';
import { getServices, getServiceStatus } from '../api/client';
import { filterAndSort, loadView, saveView } from '../utils/serviceList';
import type { ListView, ServiceState, SortKey } from '../utils/serviceList';

interface Service {
  name: string;
}

interface ServiceStatus {
  status: 'Up' | 'Down';
}

const ServiceStatusIndicator: React.FC<{ serviceName: string }> = ({ serviceName }) => {
  const { data, isLoading, isError } = useQuery<ServiceStatus, Error>({
    queryKey: ['serviceStatus', serviceName],
    queryFn: () => getServiceStatus(serviceName),
    refetchInterval: 5000,
  });

  if (isLoading) return <Badge status="processing" text="Loading..." />;
  if (isError) return <Badge status="error" text="Error" />;

  switch (data?.status) {
    case 'Up':
      return <Badge status="success" text="Up" />;
    case 'Down':
      return <Badge status="error" text="Down" />;
    default:
      return <Badge status="default" text="Unknown" />;
  }
};

const Dashboard: React.FC = () => {
  const { data: services, isLoading } = useQuery<string[], Error>({
    queryKey: ['services'],
    queryFn: getServices,
  });

  const [view, setView] = useState<ListView>(loadView);
  useEffect(() => saveView(view), [view]);

  // 與 ServiceStatusIndicator 共用同一組 queryKey，排序用的狀態不會多打 API
  const statusResults = useQueries({
    queries: (services ?? []).map(name => ({
      queryKey: ['serviceStatus', name],
      queryFn: () => getServiceStatus(name) as Promise<ServiceStatus>,
      refetchInterval: 5000,
    })),
  });
  const statuses: Record<string, ServiceState> = {};
  (services ?? []).forEach((name, i) => {
    statuses[name] = statusResults[i]?.data?.status;
  });
  const visible = filterAndSort(services ?? [], statuses, view);

  if (isLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}><Spin size="large" /></div>;
  }

  return (
    <div style={{ padding: '24px' }}>
      <h1>Service Dashboard</h1>
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search
          allowClear
          placeholder="Search services"
          value={view.search}
          onChange={(e) => setView(v => ({ ...v, search: e.target.value }))}
          style={{ width: 240 }}
        />
        <Select<SortKey>
          value={view.sortKey}
          onChange={(sortKey) => setView(v => ({ ...v, sortKey }))}
          options={[
            { value: 'name', label: 'Sort by name' },
            { value: 'status', label: 'Sort by status (Up first)' },
          ]}
          style={{ width: 200 }}
        />
        <Button
          icon={view.sortDir === 'asc' ? <SortAscendingOutlined /> : <SortDescendingOutlined />}
          onClick={() => setView(v => ({ ...v, sortDir: v.sortDir === 'asc' ? 'desc' : 'asc' }))}
        >
          {view.sortDir === 'asc' ? 'Ascending' : 'Descending'}
        </Button>
      </Space>
      <List
        grid={{ gutter: 16, xs: 1, sm: 2, md: 3, lg: 4, xl: 4, xxl: 4 }}
        locale={{ emptyText: <Empty description="No matching services" /> }}
        dataSource={visible}
        renderItem={(serviceName) => (
          <List.Item>
            <Card
              title={<Link to={`/service/${serviceName}`}>{serviceName}</Link>}
              actions={[
                <Link to={`/service/${serviceName}`}>View</Link>
              ]}
            >
              <ServiceStatusIndicator serviceName={serviceName} />
            </Card>
          </List.Item>
        )}
      />
    </div>
  );
};

export default Dashboard;